from decimal import Decimal, InvalidOperation

from django.db.models import DecimalField, OuterRef, Q, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import can
from clients.services import log, visible_clients
from company.services import get_setting, reorder, save_settings

from . import services
from .models import (
    AccountGroup, AccountType, AccountTypeRule, ExposureCover, GroupRequest, Platform, PlatformLog, Symbol, SymbolMarkup, Trade,
    TradingAccount,
)
from .serializers import (
    BulkMarkupSerializer,
    AccountGroupSerializer, AccountTypeRuleSerializer, AccountTypeSerializer, ExposureCoverSerializer, GroupRequestSerializer,
    PlatformLogSerializer, PlatformSerializer, SymbolMarkupSerializer, SymbolSerializer, TradeSerializer, TradingAccountSerializer,
)


def parse_amount(value):
    try:
        amount = Decimal(str(value))
    except InvalidOperation:
        amount = None
    if amount is None or not amount.is_finite() or amount <= 0 or amount != amount.quantize(Decimal("0.01")):
        raise ValidationError({"amount": "Enter an amount above 0 with at most 2 decimals."})
    return amount


class ReorderMixin:
    @action(detail=False, methods=["post"])
    def reorder(self, request):
        reorder(self.get_queryset(), request.data.get("ids", []), "portal_ordering")
        return Response({"detail": "Order saved."})


class PlatformViewSet(ReorderMixin, viewsets.ModelViewSet):
    feature = "Platforms Page"
    write_feature = "Server Configuration"
    queryset = Platform.objects.all()
    serializer_class = PlatformSerializer
    search_fields = ["name"]
    http_method_names = ["get", "post", "patch", "head", "options"]

    @action(detail=False, methods=["get", "patch"])
    def limit(self, request):
        if request.method == "PATCH":
            save_settings({"auto_approve_limit": request.data.get("limit")})
        return Response({"limit": get_setting("auto_approve_limit")})


class PlatformPartViewSet(viewsets.ModelViewSet):
    feature = "Platforms Page"
    write_feature = "Server Configuration"
    log_kind = "account"

    def _log(self, row, verb):
        platform = getattr(row, "platform", None) or row.account_type.platform
        PlatformLog.objects.create(platform=platform, kind=self.log_kind, created_by=self.request.user, note=f"{type(row).__name__} {row} {verb}"[:255])

    def perform_create(self, serializer):
        self._log(serializer.save(), "created")

    def perform_update(self, serializer):
        self._log(serializer.save(), "updated")

    def perform_destroy(self, instance):
        instance.enabled = False
        instance.save(update_fields=["enabled"])
        self._log(instance, "disabled")


class AccountTypeViewSet(ReorderMixin, PlatformPartViewSet):
    queryset = AccountType.objects.select_related("platform")
    serializer_class = AccountTypeSerializer
    filterset_fields = ["platform", "enabled"]
    search_fields = ["name"]

    @action(detail=True, methods=["post"])
    def duplicate(self, request, pk=None):
        copy = services.duplicate_account_type(self.get_object(), request.data.get("name"), request.user)
        return Response(self.get_serializer(copy).data, status=201)


class AccountTypeRuleViewSet(PlatformPartViewSet):
    queryset = AccountTypeRule.objects.select_related("default_group", "account_type__platform").prefetch_related("countries").order_by("id")
    serializer_class = AccountTypeRuleSerializer
    filterset_fields = ["account_type"]
    search_fields = ["name"]

    @action(detail=True, methods=["post"])
    def duplicate(self, request, pk=None):
        return Response(self.get_serializer(services.duplicate_rule(self.get_object(), request.data.get("name"))).data, status=201)


class AccountGroupViewSet(ReorderMixin, PlatformPartViewSet):
    log_kind = "group"
    queryset = AccountGroup.objects.select_related("platform", "account_type", "edited_by")
    serializer_class = AccountGroupSerializer
    filterset_fields = ["platform", "enabled"]
    search_fields = ["name"]

    def perform_update(self, serializer):
        self._log(serializer.save(edited_by=self.request.user), "updated")


class SymbolViewSet(viewsets.ModelViewSet):
    feature = "Symbols Tab"
    queryset = Symbol.objects.all()
    serializer_class = SymbolSerializer
    filterset_fields = ["platform", "category"]
    search_fields = ["name", "description"]
    action_features = {"list": (["Symbols Tab", "Request Group", "Campaigns", "Symbols Markup"], 1)}


class SymbolMarkupViewSet(viewsets.ModelViewSet):
    feature = "Symbols Markup"
    queryset = SymbolMarkup.objects.select_related("symbol__platform", "group", "edited_by").order_by("id")
    serializer_class = SymbolMarkupSerializer
    filterset_fields = ["group", "symbol"]
    search_fields = ["symbol__name", "group__name"]

    def perform_create(self, serializer):
        serializer.save(edited_by=self.request.user)

    perform_update = perform_create

    @action(detail=False, methods=["post"])
    def bulk(self, request):
        """{"markup_value": 1.5, "pip_cost": 2} plus one target: {"all": true}, {"group": 3} or {"ids": [...]}. pip_cost is optional."""
        data = BulkMarkupSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        values = dict(data.validated_data)
        rows = SymbolMarkup.objects.all()
        if not values.pop("all", False):
            group, ids = values.pop("group", None), values.pop("ids", None)
            if group is None and ids is None:
                raise ValidationError("Choose which rows to update.")
            rows = rows.filter(group=group) if group is not None else rows.filter(pk__in=ids)
        values.pop("group", None)
        values.pop("ids", None)
        return Response({"updated": rows.update(edited_by=request.user, **values)})


class TradingAccountViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    feature = "Client Portal Credentials"
    write_feature = "Server Configuration"
    action_features = {
        "open": ("CC: TA: Create New", 1), "assign": ("Link Trading Account", 1), "unlink": ("Unlink Trading Account", 1),
        "password": (["CC: TA: Details: Reset Password", "CC: TA: Details: Change Password"], 1), "demo_deposit": ("CC: TA: Create New", 1),
        "leverage": ("Leverage", 2),
    }
    serializer_class = TradingAccountSerializer
    filterset_fields = ["client", "platform", "is_demo", "book", "is_pamm_trader", "role", "account_type"]
    search_fields = ["login", "client__first_name", "client__last_name"]
    ordering_fields = ["id", "login", "balance", "credit", "margin", "leverage", "currency", "created_at", "client", "platform"]

    def get_queryset(self):
        from funding.models import Transaction

        def total(field, statuses, **extra):
            rows = Transaction.objects.filter(**{field: OuterRef("pk")}, status__in=statuses, **extra).order_by().values(field)
            column = "amount_requested" if field == "from_account" else "amount_processed"
            return Coalesce(Subquery(rows.annotate(t=Sum(column)).values("t")), Value(Decimal("0")), output_field=DecimalField(max_digits=18, decimal_places=2))

        user, linked = self.request.user, self.request.query_params.get("linked")
        scope = Q(client__in=visible_clients(user))
        if can(user, "Link Trading Account"):
            scope |= Q(client=None, role="client")
        if can(user, "Clearing Account"):
            scope |= Q(role="clearing")
        if can(user, "Company Wallet"):
            scope |= Q(role="company")
        queryset = TradingAccount.objects.filter(scope).select_related("client", "platform", "account_type", "group", "rule").annotate(
            deposits=total("to_account", ["Approved"], type__kind="deposit"), withdrawals=total("from_account", ["Approved"], type__kind="withdrawal"),
            pending_deposits=total("to_account", ["Pending"]), pending_withdrawals=total("from_account", ["Pending"]),
        )
        if linked in ("0", "1"):
            queryset = queryset.filter(role="client", client__isnull=linked == "0")
        return queryset

    def _client(self):
        client = visible_clients(self.request.user).filter(pk=self.request.data.get("client")).first()
        if client is None:
            raise ValidationError({"client": "Choose a client."})
        return client

    def _reply(self, account, status=200):
        return Response(self.get_serializer(self.get_queryset().get(pk=account.pk)).data, status=status)

    def perform_update(self, serializer):
        account = serializer.save()
        if account.client:
            log(account.client, self.request.user, f"Account {account.login} updated: {', '.join(serializer.validated_data)}")

    @action(detail=False)
    def totals(self, request):
        """Figures shown in brackets in the column headers."""
        rows = TradingAccount.objects.filter(pk__in=self.filter_queryset(self.get_queryset()).values("pk")).order_by()
        t = rows.aggregate(balance=Sum("balance"), credit=Sum("credit"), pl=Sum("floating_pl"))
        b, c, p = (t[k] or Decimal("0") for k in ("balance", "credit", "pl"))
        return Response({"balance": b, "credit": c, "equity": b + c + p, "real_equity": b + p})

    @action(detail=False, methods=["post"])
    def open(self, request):
        account_type = AccountType.objects.filter(pk=request.data.get("account_type"), enabled=True).first()
        if account_type is None:
            raise ValidationError({"account_type": "Choose an account type."})
        return self._reply(services.open_account(self._client(), account_type, request.user, request.data.get("leverage")), 201)

    @action(detail=False, methods=["post"])
    def assign(self, request):
        platform = Platform.objects.filter(pk=request.data.get("platform")).first()
        if platform is None:
            raise ValidationError({"platform": "Choose a platform."})
        return self._reply(services.assign_existing(self._client(), platform, str(request.data.get("login", "")), request.user))

    @action(detail=True, methods=["post"])
    def unlink(self, request, pk=None):
        services.unlink_account(self.get_object(), request.user)
        return Response({"detail": "Account unlinked."})

    @action(detail=True, methods=["post"])
    def password(self, request, pk=None):
        password = request.data.get("password") or None
        if password and not can(request.user, "CC: TA: Details: Change Password"):
            raise PermissionDenied("You need the 'CC: TA: Details: Change Password' permission.")
        services.reset_password(self.get_object(), request.user, password)
        return Response({"detail": "New password emailed to the client."})

    @action(detail=True, methods=["post"])
    def demo_deposit(self, request, pk=None):
        return self._reply(services.add_demo_balance(self.get_object(), parse_amount(request.data.get("amount")), request.user))

    @action(detail=True, methods=["post"])
    def leverage(self, request, pk=None):
        account = self.get_object()
        services.change_leverage(account, request.data.get("leverage"), request.user)
        return self._reply(account)


class TradeViewSet(viewsets.ReadOnlyModelViewSet):
    feature = "Client Portal Credentials"
    serializer_class = TradeSerializer
    filterset_fields = {"account": ["exact"], "account__client": ["exact"], "account__book": ["exact"], "symbol": ["exact"], "close_time": ["isnull", "date__gte", "date__lte"]}
    search_fields = ["ticket", "symbol__name", "account__login"]
    ordering_fields = ["id", "open_time", "close_time", "profit", "lots", "commission_revenue", "markup_revenue"]

    def get_queryset(self):
        queryset = Trade.objects.select_related("account__client", "account__group", "symbol").prefetch_related("account__client__tags").filter(
            account__client__in=visible_clients(self.request.user))
        issues = self.request.query_params.get("issues")
        if issues is not None:
            if not can(self.request.user, "Revenue Wallet"):
                raise PermissionDenied("You need the 'Revenue Wallet' permission.")
            queryset = queryset.filter(account__is_demo=False, close_time__isnull=False)
            queryset = queryset.exclude(revenue_error="") if issues == "1" else queryset.filter(revenue_error="")
        return queryset


class GroupRequestViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    feature = "Request Group"
    queryset = GroupRequest.objects.select_related("requested_by")
    serializer_class = GroupRequestSerializer
    search_fields = ["name"]

    def perform_create(self, serializer):
        serializer.save(requested_by=self.request.user)


class ExposureCoverViewSet(mixins.CreateModelMixin, viewsets.GenericViewSet):
    feature = "Risk Reports"
    queryset = ExposureCover.objects.all()
    serializer_class = ExposureCoverSerializer


class PlatformLogViewSet(viewsets.ReadOnlyModelViewSet):
    feature = "Platforms Page"
    queryset = PlatformLog.objects.select_related("created_by")
    serializer_class = PlatformLogSerializer
    filterset_fields = ["platform", "kind"]
    search_fields = ["note"]


class RiskReportView(APIView):
    feature = "Risk Reports"
    reports = {
        "exposure": services.exposure, "live_pl": services.live_pl, "eod_daily": services.eod,
        "eod_monthly": lambda p: services.eod(p, monthly=True), "scalpers": services.scalpers,
    }

    def get(self, request, report):
        if report not in self.reports:
            raise ValidationError("Unknown report.")
        return Response(self.reports[report](request.query_params))


class RevenueView(APIView):
    feature = "Revenue Wallet"

    def get(self, request):
        return Response({book: services.revenue_totals(book) for book in ("A", "B")})

    def post(self, request):
        from funding.services import transfer_revenue

        transfer_revenue(request.data.get("book"), parse_amount(request.data.get("amount")), request.user)
        return Response(services.revenue_totals(request.data["book"]))
