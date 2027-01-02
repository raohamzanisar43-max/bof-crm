from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.db.models import Count, F, Max, Min, Q, Sum
from django.db.models.functions import TruncDate, TruncMonth
from django.utils import timezone
from django.utils.crypto import get_random_string
from django.utils.module_loading import import_string
from rest_framework.exceptions import ValidationError

from clients.services import log, refresh_state, send_email

from .models import AccountType, EquitySnapshot, Platform, PlatformLog, Trade, TradingAccount

ZERO = Decimal("0")


# ---- Connection to the trading servers -------------------------------------------------------
class TradingGateway:
    """
    Implement this for your MT4/MT5 manager API and point TRADING_GATEWAY at it. Every method runs inside
    the database transaction that changes our own ledger: raise to roll everything back.
    """

    def open_account(self, account, password): ...
    def balance(self, account, amount, comment): ...
    def credit(self, account, amount, comment): ...
    def leverage(self, account, leverage): ...
    def password(self, account, password): ...


class LocalLedgerGateway(TradingGateway):
    """Development: the CRM database is the only ledger."""


class UnconfiguredGateway(TradingGateway):
    """Production default: never pretend money reached a trading server."""

    def _stop(self, account, *args):
        raise ValidationError(f"No connector is configured for {account.platform.name}. Set TRADING_GATEWAY.")

    open_account = balance = credit = leverage = password = _stop


def gateway_for(account):
    if not account.platform.is_external:
        return TradingGateway()  # wallets and PAMM live in the CRM only
    return import_string(settings.TRADING_GATEWAY)()


# ---- Accounts --------------------------------------------------------------------------------
def available_to_withdraw(account, exclude=None):
    """Free funds after every other pending outgoing request. `exclude` skips the request being settled."""
    from funding.models import Transaction

    pending = Transaction.objects.filter(from_account=account, status=Transaction.Status.PENDING).exclude(pk=exclude).aggregate(
        total=Sum("amount_requested"))["total"] or ZERO
    return max(ZERO, min(account.balance, account.real_equity - account.margin) - pending)


def next_login(platform):
    """Call inside a transaction: the platform row is locked so two accounts never share a login."""
    Platform.objects.select_for_update().get(pk=platform.pk)
    highest = 0
    for login in TradingAccount.objects.filter(platform=platform).values_list("login", flat=True):
        if login.isdigit():
            highest = max(highest, int(login))
    return str(max(highest + 1, 1000))


def find_rule(client, account_type):
    for rule in account_type.rules.filter(enabled=True).prefetch_related("countries", "kyc_rules"):
        countries, kyc = rule.countries.all(), rule.kyc_rules.all()
        if countries and client.country not in countries:
            continue
        if rule.regions and (client.country is None or client.country.region not in rule.regions):
            continue
        if kyc and client.kyc_rule not in kyc:
            continue
        return rule
    return None


@transaction.atomic
def open_account(client, account_type, user, leverage=None):
    if not account_type.enabled or not account_type.platform.enabled:
        raise ValidationError("This account type is disabled.")
    rule = find_rule(client, account_type)
    if rule and rule.allowed_accounts:
        if client.accounts.filter(account_type=account_type).count() >= rule.allowed_accounts:
            raise ValidationError(f"Only {rule.allowed_accounts} accounts of this type are allowed.")
    leverage = int(leverage or (rule.default_leverage if rule else 100))
    if rule and rule.leverages and leverage not in [int(x) for x in rule.leverages]:
        raise ValidationError({"leverage": "This leverage is not offered for this account type."})
    from company.services import get_setting

    a_book = get_setting("booking_enabled") == "Active" and get_setting("booking_default") == "A Book"
    account = TradingAccount.objects.create(
        book=TradingAccount.Book.A if a_book else TradingAccount.Book.B, client=client, platform=account_type.platform, account_type=account_type, rule=rule, leverage=leverage,
        group=(rule.default_group if rule else None) or account_type.groups.filter(enabled=True).first(),
        currency=account_type.currency, is_demo=account_type.is_demo, login=next_login(account_type.platform),
    )
    if account.platform.is_external:
        password = get_random_string(12)
        gateway_for(account).open_account(account, password)
        body = f"Hello {client.first_name},\n\nYour account {account.login} is open.\nYour password is: {password}"
        transaction.on_commit(lambda: send_email(client, user, "Your new trading account", body))
    log(client, user, f"Create New {account_type.name} Account")
    return account


@transaction.atomic
def assign_existing(client, platform, login, user):
    account = TradingAccount.objects.select_for_update().filter(platform=platform, login=login).first()
    if account is None:
        raise ValidationError({"login": "No account with this number on this platform."})
    if account.client_id or account.role != TradingAccount.Role.CLIENT:
        raise ValidationError({"login": "This account is already linked."})
    account.client = client
    account.save(update_fields=["client"])
    log(client, user, f"Account {login} linked")
    return account


@transaction.atomic
def unlink_account(account, user):
    client = account.client
    if client is None:
        raise ValidationError("This account is not linked.")
    if account.transactions_out.filter(status="Pending").exists() or account.transactions_in.filter(status="Pending").exists():
        raise ValidationError("Settle the pending transactions of this account first.")
    account.client = None
    account.save(update_fields=["client"])
    log(client, user, f"Account {account.login} unlinked")


def apply_balance(account, amount, comment):
    """account must already be locked by the caller."""
    if account.balance + amount < 0:
        raise ValidationError(f"Not enough funds on {account}.")
    account.balance += amount
    account.save(update_fields=["balance"])
    gateway_for(account).balance(account, amount, comment)


def apply_credit(account, amount, comment):
    if account.credit + amount < 0:
        raise ValidationError(f"Not enough credit on {account}.")
    account.credit += amount
    account.save(update_fields=["credit"])
    gateway_for(account).credit(account, amount, comment)


@transaction.atomic
def add_demo_balance(account, amount, user):
    if not account.is_demo:
        raise ValidationError("Only demo accounts can be topped up here.")
    account = TradingAccount.objects.select_for_update().get(pk=account.pk)
    apply_balance(account, amount, "Demo deposit")
    log(account.client, user, "Add Deposit Amount for demo account.")
    return account


@transaction.atomic
def change_leverage(account, leverage, user):
    try:
        leverage = int(leverage)
    except (TypeError, ValueError):
        raise ValidationError({"leverage": "Enter a number."})
    if not 1 <= leverage <= 5000:
        raise ValidationError({"leverage": "Use a value between 1 and 5000."})
    account.leverage = leverage
    account.save(update_fields=["leverage"])
    gateway_for(account).leverage(account, leverage)
    log(account.client, user, f"Leverage of account {account.login} changed to 1:{leverage}")


@transaction.atomic
def reset_password(account, user, password=None):
    if not account.platform.is_external or account.client is None:
        raise ValidationError("This account has no trading password.")
    password = password or get_random_string(12)
    if len(password) < 8:
        raise ValidationError({"password": "Use at least 8 characters."})
    gateway_for(account).password(account, password)
    client, body = account.client, f"Account: {account.login}\nYour new password is: {password}"
    transaction.on_commit(lambda: send_email(client, user, "Trading password changed", body))
    log(client, user, f"Reset Account Password for account {account.login}")


@transaction.atomic
def duplicate_account_type(account_type, name, user):
    rules = list(account_type.rules.all())
    source = AccountType.objects.get(pk=account_type.pk)
    account_type.pk, account_type.name = None, name or f"{source.name} (copy)"[:80]
    account_type.save()
    for rule in rules:
        duplicate_rule(rule, rule.name, account_type)
    PlatformLog.objects.create(platform=account_type.platform, created_by=user, note=f"Account type {account_type.name} duplicated")
    return account_type


def duplicate_rule(rule, name, account_type=None):
    countries, kyc = list(rule.countries.all()), list(rule.kyc_rules.all())
    rule.pk, rule.name = None, name or f"{rule.name} (copy)"[:100]
    rule.account_type = account_type or rule.account_type
    rule.save()
    rule.countries.set(countries)
    rule.kyc_rules.set(kyc)
    return rule


# ---- Trades ----------------------------------------------------------------------------------
@transaction.atomic
def record_closed_trade(**fields):
    """Entry point for your trade sync: stores the trade once, marks the client as trader, pays rebates."""
    from ibs.services import process_trade

    trade, created = Trade.objects.get_or_create(account=fields.pop("account"), ticket=fields.pop("ticket"), defaults=fields)
    client = trade.account.client
    if created and client and not trade.account.is_demo:
        client.last_trade_closed = trade.close_time
        client.is_trader = True
        refresh_state(client)
        client.save(update_fields=["last_trade_closed", "is_trader", "state"])
        process_trade(trade)
    return trade


# ---- Risk reports ----------------------------------------------------------------------------
def _scope(params):
    query = Q(account__is_demo=False)
    if params.get("book") in ("A", "B"):
        query &= Q(account__book=params["book"])
    if params.get("whitelabel"):
        query &= Q(account__client__whitelabel=params["whitelabel"])
    if params.get("group"):
        query &= Q(account__group=params["group"])
    return Trade.objects.filter(query).order_by()


def exposure(params):
    from .models import ExposureCover

    covers = {c.symbol_name: c for c in ExposureCover.objects.all()}
    rows = _scope(params).filter(close_time=None).values(name=F("symbol__name")).annotate(
        long=Sum("lots", filter=Q(side="Buy"), default=ZERO), short=Sum("lots", filter=Q(side="Sell"), default=ZERO),
        profit=Sum("profit", default=ZERO), trades=Count("id"),
    ).order_by("name")
    result = []
    for row in rows:
        cover = covers.get(row["name"])
        net, covered = row["long"] - row["short"], cover.covered_volume if cover else ZERO
        result.append({**row, "net": net, "covered_volume": covered, "average_price": cover.average_price if cover else ZERO, "uncovered": net - covered})
    return {
        "rows": result, "total": sum((r["net"] for r in result), ZERO),
        "highest": max((abs(r["net"]) for r in result), default=ZERO), "refreshed_at": timezone.now(),
    }


def snapshot_equity():
    """Stores today's figures of every account. Running it again on the same day replaces them."""
    today = timezone.localdate()
    rows = [
        EquitySnapshot(account=a, date=today, balance=a.balance, credit=a.credit, floating_pl=a.floating_pl, equity=a.equity)
        for a in TradingAccount.objects.all().iterator()
    ]
    EquitySnapshot.objects.bulk_create(
        rows, batch_size=500, update_conflicts=True, unique_fields=["account", "date"],
        update_fields=["balance", "credit", "floating_pl", "equity"])
    return len(rows)


def live_pl(params):
    rows = list(_scope(params).filter(close_time=None).values(
        "account_id", login=F("account__login"), group=F("account__group__name"), client_name=F("account__client__first_name"), currency=F("account__currency"),
    ).annotate(lots=Sum("lots"), profit=Sum("profit"), trades=Count("id")).order_by("profit"))
    yesterday = dict(EquitySnapshot.objects.filter(
        date=timezone.localdate() - timedelta(days=1), account_id__in=[r["account_id"] for r in rows]).values_list("account_id", "equity"))
    return [{**r, "yesterday_equity": yesterday.get(r["account_id"])} for r in rows]


def eod(params, monthly=False):
    """Company result = minus the clients' closed profit."""
    trunc = TruncMonth("close_time") if monthly else TruncDate("close_time")
    queryset = _scope(params).filter(close_time__isnull=False)
    if params.get("start"):
        queryset = queryset.filter(close_time__date__gte=params["start"])
    if params.get("end"):
        queryset = queryset.filter(close_time__date__lte=params["end"])
    if monthly and str(params.get("year", "")).isdigit():
        queryset = queryset.filter(close_time__year=int(params["year"]))
    rows = queryset.annotate(day=trunc).values("day").annotate(
        client_pl=Sum(F("profit") + F("commission") + F("swap")), lots=Sum("lots"), trades=Count("id")).order_by("day")
    return [{"label": f"{r['day']:%Y-%m}" if monthly else f"{r['day']:%Y-%m-%d}", "pl": -r["client_pl"], "lots": r["lots"], "trades": r["trades"]} for r in rows]


def scalpers(params, seconds=180):
    """Accounts that closed trades within `seconds`. The old CRM does not show its own threshold."""
    return list(_scope(params).filter(close_time__isnull=False, close_time__lte=F("open_time") + timedelta(seconds=seconds)).values(
        login=F("account__login"), group=F("account__group__name"), client_id=F("account__client_id"),
        client_name=F("account__client__first_name"), ib_name=F("account__client__ib_parent__first_name"),
        balance=F("account__balance"), equity=F("account__balance") + F("account__credit") + F("account__floating_pl"),
    ).annotate(trades=Count("id"), lots=Sum("lots"), profit=Sum("profit"), first=Min("open_time"), last=Max("close_time")).order_by("-trades"))


def revenue_totals(book):
    from company.services import get_setting
    from funding.models import CompanyWalletEntry

    total = Trade.objects.filter(account__book=book, account__is_demo=False, close_time__isnull=False, revenue_error="").aggregate(
        commission=Sum("commission_revenue", default=ZERO), markup=Sum("markup_revenue", default=ZERO))
    key = book.lower()
    rates = {n: Decimal(str(get_setting(f"{n}_{key}_{kind}_rate"))) / 100 for n, kind in (("wl", "markup"), ("tec", "markup"))}
    commission_rates = {n: Decimal(str(get_setting(f"{n}_{key}_com_rate"))) / 100 for n in ("wl", "tec")}
    share = {n: (total["markup"] * rates[n] + total["commission"] * commission_rates[n]).quantize(Decimal("0.01")) for n in ("wl", "tec")}
    moved = CompanyWalletEntry.objects.filter(source=f"{book}-Book revenue").aggregate(t=Sum("amount", default=ZERO))["t"]
    revenue = total["commission"] + total["markup"]
    return {"total": revenue, "wl": share["wl"], "dtt": share["tec"], "markups": total["markup"], "commissions": total["commission"], "transferable": revenue - moved}
