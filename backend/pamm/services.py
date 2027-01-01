from decimal import ROUND_HALF_UP, Decimal

from django.db import transaction
from django.db.models import Sum
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from clients.services import log
from trading.models import Platform, TradingAccount
from trading.services import apply_balance

from .models import PammLink, PammPeriod

ZERO, CENT = Decimal("0"), Decimal("0.01")


def performance_fee(start_equity, end_equity, net_funding, percent):
    """(profit, fee). A loss never produces a fee."""
    profit = end_equity - start_equity - net_funding
    fee = (profit * percent / 100).quantize(CENT, rounding=ROUND_HALF_UP) if profit > 0 else ZERO.quantize(CENT)
    return profit, fee


def net_funding(account, since):
    from funding.models import Transaction

    approved = Transaction.objects.filter(status="Approved", completed_at__gte=since).exclude(type__kind="credit")
    money_in = approved.filter(to_account=account).aggregate(t=Sum("amount_processed"))["t"] or ZERO
    money_out = approved.filter(from_account=account).aggregate(t=Sum("amount_requested"))["t"] or ZERO
    return money_in - money_out


@transaction.atomic
def link(trader_account, investor_account, user):
    accounts = {a.pk: a for a in TradingAccount.objects.select_for_update().filter(pk__in=[trader_account.pk, investor_account.pk]).order_by("pk")}
    trader, investor = accounts[trader_account.pk], accounts[investor_account.pk]
    if not trader.is_pamm_trader:
        raise ValidationError("This is not a PAMM trader account.")
    if not investor.platform.is_pamm:
        raise ValidationError("The investor account must be on a PAMM platform.")
    if trader.currency != investor.currency:
        raise ValidationError("Both accounts must use the same currency.")
    if investor.pamm_links.filter(active=True).exists():
        raise ValidationError("This investor account is already linked.")
    row = PammLink.objects.create(trader_account=trader, investor_account=investor, performance_fee=trader.client.performance_fee if trader.client else ZERO)
    PammPeriod.objects.create(link=row, start_date=timezone.now(), start_equity=investor.real_equity, fee_percent=row.performance_fee)
    refresh_factors(trader)
    log(investor.client, user, f"Pamm Account: {investor.login}, connected to account {trader.login} on server {trader.platform.name}")
    return row


def refresh_factors(trader):
    links = list(trader.investor_links.filter(active=True).select_related("investor_account"))
    total = sum((x.investor_account.real_equity for x in links), ZERO)
    for row in links:
        row.factor = (row.investor_account.real_equity / total).quantize(Decimal("0.000001")) if total > 0 else ZERO
        row.save(update_fields=["factor"])


def close_period(row, user):
    period = PammPeriod.objects.select_for_update().filter(link=row, end_date=None).first()
    if period is None:
        return None
    locked = {a.pk: a for a in TradingAccount.objects.select_for_update().filter(pk__in=[row.trader_account_id, row.investor_account_id]).order_by("pk")}
    investor, trader = locked[row.investor_account_id], locked[row.trader_account_id]
    period.net_funding = net_funding(investor, period.start_date)
    period.end_equity, period.end_date = investor.real_equity, timezone.now()
    _, period.fee = performance_fee(period.start_equity, period.end_equity, period.net_funding, period.fee_percent)
    period.processed_by = user
    period.save()
    if period.fee > 0:
        apply_balance(investor, -period.fee, f"Performance fee {period.pk}")
        apply_balance(trader, period.fee, f"Performance fee {period.pk}")
    return period


@transaction.atomic
def unlink(investor_account, user):
    row = PammLink.objects.select_for_update().filter(investor_account=investor_account, active=True).first()
    if row is None:
        raise ValidationError("This investor account is not linked.")
    close_period(row, user)
    row.active, row.unlinked_at = False, timezone.now()
    row.save(update_fields=["active", "unlinked_at"])
    refresh_factors(row.trader_account)
    log(investor_account.client, user, f"Pamm Account: {investor_account.login} unlinked from {row.trader_account.login}")
    return row


@transaction.atomic
def process_fees(trader_account, user):
    """Process button: closes every open period, charges the fee and starts the next period."""
    periods = []
    for row in PammLink.objects.select_for_update().filter(trader_account=trader_account, active=True).order_by("pk"):
        period = close_period(row, user)
        if period:
            periods.append(period)
            row.investor_account.refresh_from_db()
            PammPeriod.objects.create(link=row, start_date=period.end_date, start_equity=row.investor_account.real_equity, fee_percent=row.performance_fee)
    if trader_account.client:
        log(trader_account.client, user, f"Performance fees processed for {trader_account.login}: {len(periods)} investors")
    return periods


def floating_fees(trader_account):
    result = []
    for row in trader_account.investor_links.filter(active=True).select_related("investor_account__client"):
        period = row.periods.filter(end_date=None).first()
        if period is None:
            continue
        account = row.investor_account
        _, fee = performance_fee(period.start_equity, account.real_equity, net_funding(account, period.start_date), period.fee_percent)
        result.append({
            "client": account.client_id, "client_name": account.client.name if account.client else "", "login": account.login, "equity": account.equity,
            "pending_fees": fee, "processing_date": trader_account.platform.pamm_processing_time,
        })
    return result


def dashboard():
    rows = []
    for platform in Platform.objects.all():
        links = PammLink.objects.filter(trader_account__platform=platform)
        periods = PammPeriod.objects.filter(link__trader_account__platform=platform)
        traders = TradingAccount.objects.filter(platform=platform, is_pamm_trader=True)
        active = links.filter(active=True)
        fees = periods.filter(fee__gt=0)
        rows.append({
            "id": platform.pk, "name": platform.name, "total_traders": traders.order_by().values("client").distinct().count(), "trader_accounts": traders.count(),
            "total_investors": active.order_by().values("investor_account__client").distinct().count(), "investor_accounts": active.count(),
            "open_periods": periods.filter(end_date=None).count(), "total_periods": periods.count(),
            "total_fees": fees.aggregate(t=Sum("fee"))["t"] or ZERO, "fee_transactions": fees.count(),
        })
    return rows
