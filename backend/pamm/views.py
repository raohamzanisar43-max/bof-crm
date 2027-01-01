from django.db.models import Count, Q
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from clients.services import visible_clients
from trading.models import TradingAccount

from . import services
from .models import PammLink, PammPeriod
from .serializers import PammLinkSerializer, PammPeriodSerializer


class PammTraderViewSet(viewsets.GenericViewSet):
    feature = "PAMM List"
    search_fields = ["first_name", "last_name", "email"]
    ordering_fields = ["id", "first_name", "email", "phone", "performance_fee", "investors"]

    def get_queryset(self):
        return visible_clients(self.request.user).filter(is_pamm_trader=True, deleted=False).select_related("country", "manager").annotate(
            investors=Count("accounts__investor_links", filter=Q(accounts__investor_links__active=True), distinct=True)).order_by("-id")

    def list(self, request):
        page = self.paginate_queryset(self.filter_queryset(self.get_queryset()))
        return self.get_paginated_response([{
            "id": c.pk, "name": c.name, "country_name": c.country.name if c.country else "", "email": c.email, "phone": c.phone,
            "performance_fee": c.performance_fee, "investors": c.investors, "manager_name": c.manager.name if c.manager else "",
        } for c in page])


class PammLinkViewSet(viewsets.ReadOnlyModelViewSet):
    feature = "PAMM List"
    action_features = {
        "connect": ("Link to PAMM Trader", 2), "disconnect": ("UnLink From PAMM Trader", 2), "process": ("PAMM Trader Process", 2),
    }
    serializer_class = PammLinkSerializer
    filterset_fields = ["trader_account", "investor_account", "active", "investor_account__client", "trader_account__client"]

    def get_queryset(self):
        visible = visible_clients(self.request.user)
        return PammLink.objects.filter(Q(investor_account__client__in=visible) | Q(trader_account__client__in=visible)).select_related(
            "investor_account__client", "investor_account__platform", "investor_account__account_type", "trader_account")

    def _account(self, key):
        account = TradingAccount.objects.filter(pk=self.request.data.get(key) or 0, client__in=visible_clients(self.request.user)).first()
        if account is None:
            raise ValidationError({key: "Choose an account."})
        return account

    @action(detail=False, methods=["post"])
    def connect(self, request):
        row = services.link(self._account("trader_account"), self._account("investor_account"), request.user)
        return Response(self.get_serializer(row).data, status=201)

    @action(detail=False, methods=["post"])
    def disconnect(self, request):
        return Response(self.get_serializer(services.unlink(self._account("investor_account"), request.user)).data)

    @action(detail=False, methods=["post"])
    def process(self, request):
        """Needs {"trader_account": id, "confirm": "<login>"}: this moves money for every investor."""
        account = self._account("trader_account")
        if str(request.data.get("confirm", "")) != account.login:
            raise ValidationError({"confirm": "Type the account number to confirm."})
        return Response(PammPeriodSerializer(services.process_fees(account, request.user), many=True).data)

    @action(detail=False)
    def floating(self, request):
        account = TradingAccount.objects.filter(pk=request.query_params.get("trader_account") or 0, client__in=visible_clients(request.user)).first()
        rows = services.floating_fees(account) if account else []
        return Response({"count": len(rows), "results": rows})


class PammPeriodViewSet(viewsets.ReadOnlyModelViewSet):
    feature = "PAMM List"
    serializer_class = PammPeriodSerializer
    filterset_fields = {"link": ["exact"], "link__trader_account": ["exact"], "link__investor_account": ["exact"], "end_date": ["isnull"]}

    def get_queryset(self):
        visible = visible_clients(self.request.user)
        return PammPeriod.objects.filter(Q(link__investor_account__client__in=visible) | Q(link__trader_account__client__in=visible)).select_related("link__investor_account")


class PammDashboardView(APIView):
    feature = "PAMM Dashboard"

    def get(self, request):
        rows = services.dashboard()
        return Response({"count": len(rows), "results": rows})
