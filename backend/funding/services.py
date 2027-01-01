from decimal import Decimal

from django.db import transaction
from django.db.models import Q, Sum
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from clients.services import log
from tasks.models import Task
from tasks.services import create_task
from trading.models import TradingAccount
from trading.services import apply_balance, apply_credit, available_to_withdraw, revenue_totals

from .models import CompanyWalletEntry, Transaction, TransactionType

ZERO = Decimal("0")
TOPIC = {"deposit": Task.Topic.DEPOSIT, "withdrawal": Task.Topic.WITHDRAWAL, "transfer": Task.Topic.TRANSFER, "credit": Task.Topic.CREDIT}


def _lock(*accounts):
    """Lock in id order so two opposite transfers cannot deadlock."""
    ids = sorted({a.pk for a in accounts if a})
    return {a.pk: a for a in TradingAccount.objects.select_for_update(of=("self",)).select_related("platform", "client").filter(pk__in=ids).order_by("pk")}


def check_accounts(kind, client, source, target, to_client):
    if kind in ("withdrawal", "transfer") and source is None:
        raise ValidationError({"from_account": "Choose the account."})
    if kind in ("deposit", "transfer", "credit") and target is None:
        raise ValidationError({"to_account": "Choose the account."})
    if source and source.client_id != client.pk:
        raise ValidationError({"from_account": "This account belongs to another client."})
    if target and target.client_id != (to_client or client).pk:
        raise ValidationError({"to_account": "This account belongs to another client."})
    if source and target and source.pk == target.pk:
        raise ValidationError({"to_account": "Choose two different accounts."})
    for field, account in (("from_account", source), ("to_account", target)):
        if account and (account.is_demo or not account.enabled):
            raise ValidationError({field: "Demo or disabled accounts cannot be used."})


@transaction.atomic
def create_transaction(user, *, type, client, amount_requested, from_account=None, to_account=None, to_client=None, amount_processed=None, **extra):
    """Creates the request and its task. No money moves until the task is approved."""
    kind = type.kind
    check_accounts(kind, client, from_account, to_account, to_client)
    account = from_account or to_account
    if from_account:
        locked = _lock(from_account)[from_account.pk]
        if amount_requested > available_to_withdraw(locked):
            raise ValidationError({"amount_requested": f"Available to withdraw: {available_to_withdraw(locked)} {locked.currency}"})
    if from_account and to_account and from_account.currency != to_account.currency and not amount_processed:
        raise ValidationError({"amount_processed": f"Enter the amount received in {to_account.currency}."})
    row = Transaction(
        type=type, client=client, to_client=to_client, from_account=from_account, to_account=to_account, amount_requested=amount_requested,
        amount_processed=amount_processed or amount_requested, currency=account.currency, created_by=user, **extra,
    )
    row.task = create_task(client, TOPIC[kind], user, title=type.name, account=account, platform=account.platform)
    row.save()
    destination = to_account or from_account
    log(client, user, f"{type.name} request {amount_requested} {row.currency} to Account number {destination.login}", row.task)
    return row


def settle(row, approved, user):
    """Runs inside tasks.services.set_status, which holds the task lock."""
    row = Transaction.objects.select_for_update().select_related("type").get(pk=row.pk)
    if row.status != Transaction.Status.PENDING:
        raise ValidationError("This transaction is already settled.")
    if approved:
        locked = _lock(row.from_account, row.to_account)
        source, target = locked.get(row.from_account_id), locked.get(row.to_account_id)
        comment = row.platform_note or f"{row.type.name} #{row.pk}"
        if row.type.kind == TransactionType.Kind.CREDIT:
            apply_credit(target, row.amount_processed * row.type.sign, comment)
        else:
            if source:
                if row.amount_requested > available_to_withdraw(source, exclude=row.pk):
                    raise ValidationError("The account no longer has enough available funds.")
                apply_balance(source, -row.amount_requested, comment)
            if target:
                apply_balance(target, row.amount_processed, comment)
        if row.type.kind == TransactionType.Kind.DEPOSIT and not row.client.first_deposit_at:
            client = row.client
            client.first_deposit_at, client.first_deposit_amount = timezone.now(), row.amount_processed
            client.first_deposit_currency, client.client_status = row.currency, "Funded"
            client.save(update_fields=["first_deposit_at", "first_deposit_amount", "first_deposit_currency", "client_status"])
    row.status = Transaction.Status.APPROVED if approved else Transaction.Status.DECLINED
    row.completed_at = timezone.now()
    row.save(update_fields=["status", "completed_at"])


@transaction.atomic
def edit_pending(row, user, **changes):
    """Operations can correct the processed amount and commission before approving."""
    row = Transaction.objects.select_for_update().get(pk=row.pk)
    if row.status != Transaction.Status.PENDING:
        raise ValidationError("Only pending transactions can be edited.")
    for field, value in changes.items():
        setattr(row, field, value)
    row.save()
    log(row.client, user, f"Transaction #{row.pk} edited: {', '.join(changes)}", row.task)
    return row


@transaction.atomic
def cancel(row, user):
    from tasks.services import set_status

    if row.status != Transaction.Status.PENDING:
        raise ValidationError("Only pending transactions can be cancelled.")
    set_status(row.task_id, Task.Status.REMOVED, user, silent=True)
    Transaction.objects.filter(pk=row.pk).update(status=Transaction.Status.CANCELLED)


def client_totals(client):
    """Summary table of the profile tab plus the funding figures, one row per currency."""
    result = {}

    def row(currency):
        return result.setdefault(currency, {k: ZERO for k in ("balance", "equity", "floating_pl", "credit", "deposits", "withdrawals", "transfers_in", "transfers_out", "credits")} | {"currency": currency, "pending": 0})

    for account in client.accounts.filter(is_demo=False):
        line = row(account.currency)
        line["balance"] += account.balance
        line["equity"] += account.equity
        line["floating_pl"] += account.floating_pl
        line["credit"] += account.credit
    approved = Transaction.objects.filter(status=Transaction.Status.APPROVED).order_by()
    sent, received = Q(client=client), Q(to_client=client) | Q(client=client, to_client=None)
    for key, kind, who in (
        ("deposits", "deposit", sent), ("withdrawals", "withdrawal", sent), ("credits", "credit", sent),
        ("transfers_out", "transfer", sent), ("transfers_in", "transfer", received),
    ):
        for entry in approved.filter(who, type__kind=kind).values("currency").annotate(total=Sum("amount_processed")):
            row(entry["currency"])[key] += entry["total"]
    for currency in result:
        result[currency]["pending"] = Transaction.objects.filter(client=client, currency=currency, status="Pending").count()
    return list(result.values())


@transaction.atomic
def transfer_revenue(book, amount, user):
    if book not in ("A", "B"):
        raise ValidationError({"book": "Choose A or B."})
    wallet = TradingAccount.objects.select_for_update().filter(role=TradingAccount.Role.COMPANY, currency="USD").first()
    if wallet is None:
        raise ValidationError("There is no USD company wallet.")
    if amount > revenue_totals(book)["transferable"]:
        raise ValidationError({"amount": "This is more than the revenue that is still available."})
    apply_balance(wallet, amount, f"{book}-Book revenue")
    return CompanyWalletEntry.objects.create(source=f"{book}-Book revenue", amount=amount, account=wallet, created_by=user, comment="Revenue transfer")
