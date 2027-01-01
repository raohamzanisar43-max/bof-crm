from decimal import ROUND_HALF_UP, Decimal

from django.db import IntegrityError, transaction
from rest_framework.exceptions import ValidationError

from clients.models import Client
from clients.services import log, refresh_state

from .models import Campaign, Rebate, RebateIssue, RebateValue

CENT = Decimal("0.01")
MAX_TREE = 50


# ---- Pure calculation ------------------------------------------------------------------------
def rebate_amount(rule_type, value, lots, contract_size=Decimal("0"), point=Decimal("0")):
    """Currency/Lot pays `value` per lot. Point/Lot pays `value` points of the lot's contract size."""
    amount = value * lots
    if rule_type == "Point/Lot":
        amount = value * point * contract_size * lots
    return amount.quantize(CENT, rounding=ROUND_HALF_UP)


def level_map(chain_length, levels, levels_type):
    """
    Index in the IB chain (0 = direct IB, last = top IB) -> list of rule levels it is paid for.
    Distributed: as 'L0 Direct IB', and the levels nobody fills go to the top IB.
    """
    if chain_length == 0 or levels == 0:
        return {}
    used = min(chain_length, levels)
    if levels_type == "L0 Top IB":
        return {chain_length - 1 - level: [level] for level in range(used)}
    if levels_type == "L-MAX Direct IB":
        return {i: [levels - 1 - i] for i in range(used)}
    result = {i: [i] for i in range(used)}
    if levels_type == "Distributed":
        result[used - 1] += list(range(used, levels))
    return result


# ---- IB tree ---------------------------------------------------------------------------------
def ib_chain(client):
    """Direct IB first, top IB last. Stops if the data contains a loop."""
    chain, seen, node = [], {client.pk}, client.ib_parent
    while node and node.pk not in seen and len(chain) < MAX_TREE:
        chain.append(node)
        seen.add(node.pk)
        node = node.ib_parent
    return chain


def ib_tree(ib, depth=0):
    if depth >= MAX_TREE:
        return None
    children = ib.referrals.filter(deleted=False).select_related("ib_campaign")
    return {
        "id": ib.pk, "name": ib.name, "is_ib": ib.is_ib, "campaign": ib.ib_campaign.name if ib.ib_campaign else "",
        "accounts": list(ib.accounts.values("id", "login", "currency")), "children": [ib_tree(c, depth + 1) for c in children],
    }


@transaction.atomic
def set_ib(client, user, is_ib):
    client.is_ib = is_ib
    if is_ib:
        client.ib_campaign = client.ib_campaign or Campaign.objects.filter(is_default=True, deleted=False).first()
        note = f"Set '{client.name}' as IB"
        if client.ib_campaign:
            note += f" and assigned to default campaign ({client.ib_campaign.pk}: {client.ib_campaign.name})"
    else:
        client.ib_campaign = None
        note = f"IB disabled for '{client.name}' and removed from campaign"
    refresh_state(client)
    client.save()
    log(client, user, note)


# ---- Campaigns -------------------------------------------------------------------------------
@transaction.atomic
def set_default(campaign):
    Campaign.objects.filter(kind=campaign.kind, is_default=True).exclude(pk=campaign.pk).update(is_default=False)


M2M_CAMPAIGN = ["platforms", "groups", "account_types", "excluded_clients", "excluded_accounts"]


@transaction.atomic
def duplicate_rule(rule, name, campaign=None):
    values = list(rule.values.all())
    links = {f: list(getattr(rule, f).all()) for f in M2M_CAMPAIGN + ["direct_ibs"]}
    rule.pk, rule.name, rule.campaign = None, (name or f"{rule.name} (copy)")[:120], campaign or rule.campaign
    rule.save()
    for field, rows in links.items():
        getattr(rule, field).set(rows)
    RebateValue.objects.bulk_create(RebateValue(rule=rule, symbol_id=v.symbol_id, level=v.level, value=v.value) for v in values)
    return rule


@transaction.atomic
def duplicate_campaign(campaign, name):
    rules = list(campaign.rules.all())
    links = {f: list(getattr(campaign, f).all()) for f in M2M_CAMPAIGN}
    campaign.pk, campaign.name, campaign.is_default = None, (name or f"{campaign.name} (copy)")[:120], False
    campaign.save()
    for field, rows in links.items():
        getattr(campaign, field).set(rows)
    for rule in rules:
        duplicate_rule(rule, rule.name, campaign)
    return campaign


@transaction.atomic
def set_values(rule, rows):
    """rows: [{"symbol": id, "level": 0, "value": "1.5"}]"""
    for row in rows:
        try:
            value, level = Decimal(str(row["value"])), int(row["level"])
        except (KeyError, ArithmeticError, TypeError, ValueError):
            raise ValidationError("Each row needs a symbol, a level and a number.")
        if not value.is_finite() or value < 0 or not 0 <= level < rule.levels:
            raise ValidationError("Values must be 0 or more and levels must exist in this rule.")
        RebateValue.objects.update_or_create(rule=rule, symbol_id=row["symbol"], level=level, defaults={"value": value})


def rule_matches(rule, account, direct_ib):
    """Empty filter = All, for the campaign and for the rule."""
    for owner in (rule.campaign, rule):
        for field, value in (("platforms", account.platform_id), ("groups", account.group_id), ("account_types", account.account_type_id)):
            allowed = [x.pk for x in getattr(owner, field).all()]
            if allowed and value not in allowed:
                return False
        if account.client_id in [c.pk for c in owner.excluded_clients.all()] or account.pk in [a.pk for a in owner.excluded_accounts.all()]:
            return False
    direct = [c.pk for c in rule.direct_ibs.all()]
    return not direct or direct_ib.pk in direct


def structure(account):
    """Rebates Structure dialog: who earns what on each symbol of this account."""
    client = account.client
    chain = ib_chain(client) if client else []
    rows, campaign = [], chain[0].ib_campaign if chain else None
    if campaign:
        for rule in campaign.rules.filter(active=True):
            if not rule_matches(rule, account, chain[0]):
                continue
            levels = level_map(len(chain), rule.levels, rule.levels_type)
            values = {}
            for value in rule.values.filter(symbol__platform=account.platform).select_related("symbol"):
                values.setdefault(value.symbol, {})[value.level] = value.value
            for symbol, by_level in values.items():
                paid = {i: sum((by_level.get(x, Decimal("0")) for x in lv), Decimal("0")) for i, lv in levels.items()}
                rows.append({"symbol": symbol.name, "group": symbol.category, "rule": rule.name, "total": sum(by_level.values()), "ibs": {chain[i].name: v for i, v in paid.items()}})
    return {"ib_tree": [{"level": i, "id": c.pk, "name": c.name} for i, c in enumerate(chain)], "campaign": campaign.name if campaign else "", "rows": rows}


# ---- Paying rebates --------------------------------------------------------------------------
def _ib_wallet(ib, currency):
    from trading.models import TradingAccount

    wallet = TradingAccount.objects.select_for_update().filter(client=ib, platform__kind="IB Wallet", currency=currency, enabled=True).first()
    if wallet is None:
        raise ValidationError(f"IB {ib.pk} has no {currency} IB Wallet.")
    return wallet


def process_trade(trade):
    """Pays every matching rule once. Problems are stored as issues and can be reprocessed."""
    client = trade.account.client
    chain = ib_chain(client) if client else []
    if not chain or trade.rebates_processed:
        return
    campaign, rule = chain[0].ib_campaign, None
    try:
        if campaign is None or not campaign.active or campaign.deleted:
            raise ValidationError("The direct IB has no active campaign.")
        with transaction.atomic():
            matched = False
            for rule in campaign.rules.filter(active=True, type__in=["Point/Lot", "Currency/Lot"]):
                if rule_matches(rule, trade.account, chain[0]):
                    matched = True
                    _pay_rule(rule, trade, chain)
            if not matched:
                rule = None
                raise ValidationError("No rule matches this account.")
            trade.rebates_processed = True
            trade.save(update_fields=["rebates_processed"])
        RebateIssue.objects.filter(trade=trade).delete()
    except (ValidationError, IntegrityError) as exc:
        detail = exc.detail[0] if isinstance(exc, ValidationError) and isinstance(exc.detail, list) else str(exc)
        RebateIssue.objects.update_or_create(trade=trade, defaults={"ib": chain[0], "campaign": campaign, "rule": rule, "error": str(detail)[:255]})


def _pay_rule(rule, trade, chain):
    from trading.services import apply_balance

    values = {v.level: v.value for v in rule.values.filter(symbol=trade.symbol)}
    if not values:
        raise ValidationError(f"Rule {rule.name} has no value for {trade.symbol.name}.")
    size = trade.symbol.override_contract or trade.symbol.contract_size
    for index, levels in level_map(len(chain), rule.levels, rule.levels_type).items():
        for level in levels:
            amount = rebate_amount(rule.type, values.get(level, Decimal("0")), trade.lots, size, trade.symbol.point)
            if amount <= 0:
                continue
            Rebate.objects.create(trade=trade, ib=chain[index], campaign=rule.campaign, rule=rule, level=level, amount=amount, currency=rule.currency)
            apply_balance(_ib_wallet(chain[index], rule.currency), amount, f"Rebate {trade.ticket}")


def reprocess(issues):
    done = 0
    for issue in issues.select_related("trade__account__client"):
        process_trade(issue.trade)
        done += issue.trade.rebates_processed
    return done


# ---- Links -----------------------------------------------------------------------------------
def link_url(kind, code):
    from django.conf import settings

    return f"{settings.CLIENT_PORTAL_URL}/register?{kind}={code}"


def possible_ibs(user):
    from clients.services import visible_clients

    return visible_clients(user).filter(is_ib=True, deleted=False).order_by("first_name")


def report_scope(user, queryset):
    from clients.services import visible_clients

    return queryset.filter(ib__in=visible_clients(user)) if not isinstance(user, Client) else queryset.none()
