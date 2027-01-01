from datetime import timedelta
from decimal import Decimal

from django.db.models import Avg, Count, Max, Min, Q, Sum
from django.db.models.functions import TruncDay, TruncMonth, TruncQuarter, TruncWeek, TruncYear
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from accounts.permissions import can
from clients.models import Client, Reminder
from clients.services import visible_clients
from funding.models import Transaction
from tasks.services import visible_tasks

ZERO = Decimal("0")
TRUNC = {"Daily": TruncDay, "Weekly": TruncWeek, "Monthly": TruncMonth, "Quarterly": TruncQuarter, "Yearly": TruncYear}


# ---- Sales dashboard -------------------------------------------------------------------------
def sales_scope(user, params):
    clients = visible_clients(user).filter(deleted=False)
    if params.get("operator"):
        clients = clients.filter(manager=params["operator"])
    if params.get("department"):
        clients = clients.filter(manager__departments=params["department"])
    return clients


def sales_dashboard(user, params):
    today = timezone.localdate()
    month, quarter = today.replace(day=1), today.replace(month=3 * ((today.month - 1) // 3) + 1, day=1)
    clients = sales_scope(user, params)
    deposits = Transaction.objects.filter(client__in=clients, type__kind="deposit", status="Approved")
    funded, reminders = clients.filter(first_deposit_at__isnull=False), Reminder.objects.filter(client__in=clients, status="Pending")
    if params.get("operator"):
        reminders = reminders.filter(remind_to=params["operator"])

    def by_currency(queryset):
        return {r["currency"]: r["t"] for r in queryset.order_by().values("currency").annotate(t=Sum("amount_processed"))}

    return {
        "deposits_month": by_currency(deposits.filter(completed_at__date__gte=month)), "deposits_quarter": by_currency(deposits.filter(completed_at__date__gte=quarter)),
        "funded_month": funded.filter(first_deposit_at__date__gte=month).count(), "funded_quarter": funded.filter(first_deposit_at__date__gte=quarter).count(),
        "new_reminders": reminders.filter(remind_at__date=today, created_at__date=today).count(),
        "follow_up_reminders": reminders.filter(remind_at__date=today, client__lead_status=Client.LeadStatus.FOLLOW_UP).count(),
        "missed_reminders": reminders.filter(remind_at__lt=timezone.now()).count(),
        "assigned_today": clients.filter(assigned_on__date=today).count(), "assigned_total": clients.filter(manager__isnull=False).count(),
    }


def money_chart(user, params):
    trunc = TRUNC.get(params.get("period", "Daily"), TruncDay)
    span = {"Weekly": 84, "Monthly": 365}.get(params.get("period"), 30)
    rows = Transaction.objects.filter(
        client__in=sales_scope(user, params), status="Approved", currency=params.get("currency", "USD"), type__kind__in=["deposit", "withdrawal"],
        completed_at__gte=timezone.now() - timedelta(days=span),
    ).order_by().annotate(day=trunc("completed_at")).values("day").annotate(
        deposits=Sum("amount_processed", filter=Q(type__kind="deposit"), default=ZERO),
        withdrawals=Sum("amount_processed", filter=Q(type__kind="withdrawal"), default=ZERO)).order_by("day")
    return [{"label": f"{r['day']:%Y-%m-%d}", "deposits": r["deposits"], "withdrawals": -r["withdrawals"]} for r in rows]


def conversion_chart(user, params):
    wanted = [s for s in params.get("statuses", "").split(",") if s] or ["Trader", "Funded", "Verified"]
    counts = dict(sales_scope(user, params).order_by().values_list("client_status").annotate(Count("id")))
    leads = dict(sales_scope(user, params).filter(state="Lead").order_by().values_list("lead_status").annotate(Count("id")))
    return [{"label": s, "count": counts.get(s, 0) + leads.get(s, 0)} for s in wanted]


# ---- Custom reports --------------------------------------------------------------------------
def _clients(user):
    return visible_clients(user)


def _transactions(user):
    return Transaction.objects.filter(client__in=visible_clients(user))


def _accounts(user):
    from trading.models import TradingAccount

    return TradingAccount.objects.filter(client__in=visible_clients(user))


def _trades(user):
    from trading.models import Trade

    return Trade.objects.filter(account__client__in=visible_clients(user), close_time__isnull=False)


def _rebates(user):
    from ibs.models import Rebate

    return Rebate.objects.filter(ib__in=visible_clients(user))


# Only these fields can be queried. kind: text | number | date | boolean
SOURCES = {
    "clients": ("Data: Clients Report", _clients, {
        "id": ("Client ID", "id", "number"), "first_name": ("First Name", "first_name", "text"), "last_name": ("Last Name", "last_name", "text"),
        "email": ("Email", "email", "text"), "country": ("Country", "country__name", "text"), "state": ("State", "state", "text"),
        "client_status": ("Client Status", "client_status", "text"), "lead_status": ("Lead Status", "lead_status", "text"),
        "manager": ("Manager", "manager__first_name", "text"), "verified": ("Is Verified", "verified", "boolean"), "is_ib": ("Is IB", "is_ib", "boolean"),
        "first_deposit": ("First Deposit Amount", "first_deposit_amount", "number"), "created": ("Creation Date", "created_at", "date"),
    }),
    "transactions": ("Data: Transactions Report", _transactions, {
        "id": ("ID", "id", "number"), "client_id": ("Client ID", "client_id", "number"), "client": ("Client Name", "client__first_name", "text"),
        "type": ("Type", "type__kind", "text"), "sub_type": ("Sub-Type", "type__name", "text"), "method": ("Method", "method__name", "text"),
        "status": ("Status", "status", "text"), "currency": ("Currency", "currency", "text"), "requested": ("Amount Requested", "amount_requested", "number"),
        "processed": ("Amount Processed", "amount_processed", "number"), "created": ("Date Issued", "created_at", "date"), "completed": ("Date Completed", "completed_at", "date"),
    }),
    "accounts": ("Data: Accounts Report", _accounts, {
        "login": ("Login", "login", "text"), "client_id": ("Client ID", "client_id", "number"), "platform": ("Platform", "platform__name", "text"),
        "type": ("Account Type", "account_type__name", "text"), "group": ("Group", "group__name", "text"), "currency": ("Currency", "currency", "text"),
        "balance": ("Balance", "balance", "number"), "credit": ("Credit", "credit", "number"), "floating": ("Floating P/L", "floating_pl", "number"),
        "demo": ("Is Demo", "is_demo", "boolean"), "created": ("Creation Date", "created_at", "date"),
    }),
    "revenue": ("Data: Revenue Report", _trades, {
        "ticket": ("Deal ID", "ticket", "text"), "login": ("Login", "account__login", "text"), "symbol": ("Symbol", "symbol__name", "text"),
        "book": ("Book", "account__book", "text"), "lots": ("Lots", "lots", "number"), "profit": ("Profit", "profit", "number"),
        "commission": ("Commission Revenue", "commission_revenue", "number"), "markup": ("Markup Revenue", "markup_revenue", "number"), "closed": ("Close Time", "close_time", "date"),
    }),
    "rebates": ("Data: IB Rebates", _rebates, {
        "ib_id": ("IB ID", "ib_id", "number"), "ib": ("IB Name", "ib__first_name", "text"), "campaign": ("Campaign", "campaign__name", "text"),
        "rule": ("Rule", "rule__name", "text"), "currency": ("Currency", "currency", "text"), "amount": ("Rebate", "amount", "number"), "created": ("Date", "created_at", "date"),
    }),
}
OPERATORS = {"=": "iexact", "contains": "icontains", "starts": "istartswith", "ends": "iendswith", ">": "gt", ">=": "gte", "<": "lt", "<=": "lte", "in": "in"}
AGGREGATES = {"sum": Sum, "avg": Avg, "min": Min, "max": Max, "count": Count}


def source_list(user):
    return [{"id": k, "name": k.title(), "fields": [{"id": f, "name": v[0], "kind": v[2]} for f, v in fields.items()]} for k, (feature, _, fields) in SOURCES.items() if can(user, feature)]


def _date_range(name):
    today = timezone.localdate()
    monday, first = today - timedelta(days=today.weekday()), today.replace(day=1)
    last_month = (first - timedelta(days=1)).replace(day=1)
    return {
        "Current Day": (today, today), "Last 7 Days": (today - timedelta(days=6), today), "Last 31 Days": (today - timedelta(days=30), today),
        "Last 365 Days": (today - timedelta(days=364), today), "This Week": (monday, today), "Last Week": (monday - timedelta(days=7), monday - timedelta(days=1)),
        "This Month": (first, today), "Last Month": (last_month, first - timedelta(days=1)), "This Year": (today.replace(month=1, day=1), today),
        "Last Year": (today.replace(year=today.year - 1, month=1, day=1), today.replace(year=today.year - 1, month=12, day=31)),
    }.get(name)


def run_widget(user, widget, extra_filters=()):
    """
    Table:  {"source", "columns": [...], "filters": [{"field","op","value"}], "sort", "limit"}
    Grouped / chart / pie / card: add {"group": field, "period": "Monthly", "aggregate": "sum", "value": field}
    """
    if widget.get("source") not in SOURCES:
        raise ValidationError({"source": "Unknown data source."})
    feature, base, fields = SOURCES[widget["source"]]
    if not can(user, feature):
        raise PermissionDenied(f"You need the '{feature}' permission.")

    def column(key):
        if key not in fields:
            raise ValidationError({"field": f"Unknown field: {key}"})
        return fields[key][1]

    queryset = base(user)
    for item in [*widget.get("filters", []), *extra_filters]:
        name, kind, value = column(item.get("field")), fields[item["field"]][2], item.get("value")
        if value in (None, "", "All", "All Time", []):
            continue
        try:
            if kind == "date":
                window = _date_range(value) or tuple(str(value).split(" <> "))
                if len(window) != 2:
                    raise ValueError
                queryset = queryset.filter(**{f"{name}__date__gte": window[0], f"{name}__date__lte": window[1]})
            elif kind == "boolean":
                queryset = queryset.filter(**{name: str(value).lower() in ("yes", "true", "1")})
            else:
                queryset = queryset.filter(**{f"{name}__{OPERATORS.get(item.get('op', '='), 'iexact')}": value})
        except (ValueError, TypeError) as exc:
            raise ValidationError({"filters": f"Invalid value for {item['field']}."}) from exc
    limit = min(int(widget.get("limit") or 100), 1000)
    group, aggregate = widget.get("group"), widget.get("aggregate")
    if aggregate:
        if aggregate not in AGGREGATES:
            raise ValidationError({"aggregate": "Unknown aggregate."})
        value_key = widget.get("value") or next(iter(fields))
        if aggregate in ("sum", "avg") and fields.get(value_key, ("", "", ""))[2] != "number":
            raise ValidationError({"value": "Choose a number field."})
        measure = AGGREGATES[aggregate](column(value_key))
        if not group:
            return {"value": queryset.order_by().aggregate(v=measure)["v"] or 0}
        name = column(group)
        if fields[group][2] == "date":
            queryset, name = queryset.annotate(bucket=TRUNC.get(widget.get("period"), TruncDay)(name)), "bucket"
        rows = queryset.order_by().values(name).annotate(v=measure).order_by(name if name == "bucket" else "-v")[:limit]
        return {"rows": [{"label": f"{r[name]:%Y-%m-%d}" if name == "bucket" and r[name] else str(r[name] if r[name] is not None else "N/A"), "value": r["v"] or 0} for r in rows]}
    columns = widget.get("columns") or list(fields)[:8]
    sort = widget.get("sort") or ""
    queryset = queryset.order_by(("-" if sort.startswith("-") else "") + column(sort.lstrip("-"))) if sort else queryset.order_by("-pk")
    values = queryset.values_list(*[column(c) for c in columns])[:limit]
    return {"columns": [[c, fields[c][0]] for c in columns], "rows": [dict(zip(columns, row)) for row in values]}


# ---- Notifications ---------------------------------------------------------------------------
def notification_center(user):
    now = timezone.now()
    due = Reminder.objects.filter(remind_to=user, status="Pending", remind_at__lte=now).select_related("client")[:20]
    return {
        "unread": user.notifications.filter(read=False).count() + len(due), "open_tasks": visible_tasks(user).filter(assigned_to=user, processed_at=None).count(),
        "due_reminders": [{"id": r.pk, "client": r.client_id, "text": f"{r.client.name}: {r.note or 'Reminder'}", "remind_at": r.remind_at} for r in due],
    }


def reports_for(user, tab="all"):
    from .models import CustomReport

    shared = Q(access__employee=user) | Q(access__department__in=user.departments.all())
    queryset = CustomReport.objects.select_related("owner").prefetch_related("access", "favorites")
    if tab == "me":
        return queryset.filter(owner=user)
    if tab == "shared":
        return queryset.filter(shared).exclude(owner=user).distinct()
    return queryset if can(user, "Access All Reports") else queryset.filter(Q(owner=user) | shared).distinct()


def can_write_report(user, report):
    if report.owner_id == user.pk or user.is_superuser:
        return True
    return report.access.filter(Q(employee=user) | Q(department__in=user.departments.all()), level="Write").exists()
