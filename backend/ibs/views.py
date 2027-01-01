from django.db.models import Count, Q, Sum
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from accounts.permissions import can
from clients.models import Client
from clients.services import log, visible_clients
from clients.views import ClientScopedMixin
from trading.models import Platform, TradingAccount

from . import services
from .models import Campaign, IBLink, Rebate, RebateIssue, RebateRule, SalesLink
from .serializers import (
    CampaignSerializer, IBLinkSerializer, RebateIssueSerializer, RebateRuleSerializer, RebateSerializer, RebateValueSerializer,
    SalesLinkSerializer,
)


class IBViewSet(viewsets.GenericViewSet):
    feature = "IB Details Card"
    search_fields = ["first_name", "last_name", "email"]
    ordering_fields = ["id", "first_name", "email", "phone", "commission", "referrals_total"]

    def get_queryset(self):
        return visible_clients(self.request.user).filter(is_ib=True, deleted=False).select_related("country", "manager", "ib_campaign").annotate(
            referrals_total=Count("referrals", distinct=True)).order_by("-id")

    def list(self, request):
        page = self.paginate_queryset(self.filter_queryset(self.get_queryset()))
        paid = dict(Rebate.objects.filter(ib__in=[c.pk for c in page]).order_by().values_list("ib").annotate(Sum("amount")))
        return self.get_paginated_response([{
            "id": c.pk, "name": c.name, "country_name": c.country.name if c.country else "", "email": c.email, "phone": c.phone,
            "campaign_name": c.ib_campaign.name if c.ib_campaign else "", "commission": paid.get(c.pk, 0), "referrals": c.referrals_total,
            "manager_name": c.manager.name if c.manager else "",
        } for c in page])

    @action(detail=False, url_path="options")
    def options_list(self, request):
        return Response([{"id": c.pk, "name": f"{c.name} {c.pk}"} for c in services.possible_ibs(request.user)])

    @action(detail=True)
    def tree(self, request, pk=None):
        return Response(services.ib_tree(self.get_object()))


class CampaignViewSet(viewsets.ModelViewSet):
    feature = "Campaigns"
    serializer_class = CampaignSerializer
    filterset_fields = ["kind", "active", "platforms"]
    search_fields = ["name"]
    ordering_fields = ["id", "name", "rules_count", "ibs_count"]

    def get_queryset(self):
        return Campaign.objects.filter(deleted=False).prefetch_related("rules", "platforms").annotate(
            rules_count=Count("rules", distinct=True), ibs_count=Count("clients", distinct=True)).order_by("-id")

    def _save(self, serializer):
        campaign = serializer.save()
        if campaign.is_default:
            services.set_default(campaign)

    perform_create = perform_update = _save

    def perform_destroy(self, instance):
        if instance.clients.exists():
            raise ValidationError("Move the linked IBs to another campaign first.")
        instance.deleted, instance.active, instance.is_default = True, False, False
        instance.save(update_fields=["deleted", "active", "is_default"])

    @action(detail=True, methods=["post"])
    def duplicate(self, request, pk=None):
        copy = services.duplicate_campaign(Campaign.objects.get(pk=self.get_object().pk), request.data.get("name"))
        return Response(self.get_serializer(self.get_queryset().get(pk=copy.pk)).data, status=201)

    @action(detail=True, methods=["get", "post"])
    def ibs(self, request, pk=None):
        campaign = self.get_object()
        if request.method == "POST":
            ib = visible_clients(request.user).filter(pk=request.data.get("client"), is_ib=True).first()
            if ib is None:
                raise ValidationError({"client": "Choose an IB."})
            ib.ib_campaign = campaign
            ib.save(update_fields=["ib_campaign"])
            log(ib, request.user, f"Assign {ib.pk}: {ib.name} to ({campaign.pk}: {campaign.name}) Campaign")
        rows = Client.objects.filter(ib_campaign=campaign, pk__in=visible_clients(request.user)).select_related("country", "city")
        return Response([{
            "id": c.pk, "name": c.name, "email": c.email, "country_name": c.country.name if c.country else "", "city_name": c.city.name if c.city else "",
        } for c in rows])


class RebateRuleViewSet(viewsets.ModelViewSet):
    feature = "Campaigns"
    queryset = RebateRule.objects.prefetch_related("platforms", "direct_ibs").order_by("id")
    serializer_class = RebateRuleSerializer
    filterset_fields = ["campaign", "active"]
    search_fields = ["name"]

    def perform_destroy(self, instance):
        if instance.rebates.exists():
            raise ValidationError("This rule already paid rebates. Disable it instead.")
        instance.delete()

    @action(detail=True, methods=["post"])
    def duplicate(self, request, pk=None):
        campaign = Campaign.objects.filter(pk=request.data.get("campaign") or 0, deleted=False).first()
        return Response(self.get_serializer(services.duplicate_rule(self.get_object(), request.data.get("name"), campaign)).data, status=201)

    @action(detail=True, methods=["get", "post"])
    def values(self, request, pk=None):
        rule = self.get_object()
        if request.method == "POST":
            services.set_values(rule, request.data.get("rows", []))
        return Response(RebateValueSerializer(rule.values.all(), many=True).data)


class RebateViewSet(viewsets.ReadOnlyModelViewSet):
    feature = "Rebates Report"
    serializer_class = RebateSerializer
    filterset_fields = {"campaign": ["exact"], "rule": ["exact"], "ib": ["exact"], "trade__account__platform": ["exact"], "created_at": ["date__gte", "date__lte"]}
    search_fields = ["trade__ticket", "ib__first_name", "ib__last_name"]
    ordering_fields = ["id", "amount", "created_at", "level"]

    def get_queryset(self):
        return services.report_scope(self.request.user, Rebate.objects.select_related(
            "ib", "campaign", "rule", "trade__symbol", "trade__account__client", "trade__account__platform"))

    @action(detail=False)
    def platforms(self, request):
        """First screen of the Rebates Report."""
        return Response({"count": Platform.objects.count(), "results": [
            {"id": p.pk, "name": p.name, "tickets": p.accounts.filter(trades__rebates_processed=True).values("trades").count()} for p in Platform.objects.all()]})

    @action(detail=False)
    def structure(self, request):
        account = TradingAccount.objects.filter(pk=request.query_params.get("account") or 0, client__in=visible_clients(request.user)).first()
        if account is None:
            raise ValidationError({"account": "Choose an account."})
        return Response(services.structure(account))


class RebateIssueViewSet(viewsets.ReadOnlyModelViewSet):
    feature = "Rebates Report"
    serializer_class = RebateIssueSerializer
    filterset_fields = {"campaign": ["exact"], "trade__account__platform": ["exact"]}
    search_fields = ["trade__ticket", "error"]

    def get_queryset(self):
        return services.report_scope(self.request.user, RebateIssue.objects.select_related(
            "ib", "trade__symbol", "trade__account__client", "trade__account__group", "trade__account__account_type"))

    @action(detail=False, methods=["post"])
    def reprocess(self, request):
        """{"ids": [...]} or {} for all visible issues"""
        issues, ids = self.filter_queryset(self.get_queryset()), request.data.get("ids")
        return Response({"processed": services.reprocess(issues.filter(pk__in=ids) if ids else issues)})


class IBLinkViewSet(ClientScopedMixin, viewsets.ModelViewSet):
    feature = "IB Details Card"
    serializer_class = IBLinkSerializer
    filterset_fields = ["client", "active", "is_special"]
    search_fields = ["name", "client__first_name", "client__last_name"]
    ordering_fields = ["id", "name", "clicks", "created_at"]
    queryset = IBLink.objects.select_related("client", "kyc_rule").annotate(
        registrations_count=Count("registrations", distinct=True),
        funded_count=Count("registrations", filter=Q(registrations__client__first_deposit_at__isnull=False), distinct=True),
    ).order_by("-id")


class SalesLinkViewSet(viewsets.ModelViewSet):
    write_feature = None
    open_write = True
    serializer_class = SalesLinkSerializer
    filterset_fields = ["active"]
    search_fields = ["name", "owner__first_name", "owner__last_name"]
    ordering_fields = ["id", "name", "clicks", "created_at"]

    def get_queryset(self):
        user = self.request.user
        queryset = SalesLink.objects.select_related("owner", "kyc_rule").annotate(registrations_count=Count("registrations", distinct=True)).order_by("-id")
        scope = self.request.query_params.get("scope", "mine" if self.action == "list" else "all")
        if scope == "all" and can(user, "All Link"):
            return queryset
        if scope in ("all", "department") and can(user, "Department Link"):
            return queryset.filter(owner__departments__in=user.departments.all()).distinct()
        return queryset.filter(owner=user)

    def _save(self, serializer):
        user = self.request.user
        owner = serializer.validated_data.get("owner") or getattr(serializer.instance, "owner", user)
        if owner != user and owner != getattr(serializer.instance, "owner", None) and not can(user, "Assign to Employee", 1):
            raise PermissionDenied("You need the 'Assign to Employee' permission.")
        serializer.save(owner=owner)

    perform_create = perform_update = _save

    @action(detail=True)
    def clients(self, request, pk=None):
        rows = visible_clients(request.user).filter(link_registration__sales_link=self.get_object()).select_related("link_registration")
        return Response([{"id": c.pk, "first_name": c.first_name, "last_name": c.last_name, "created_at": c.link_registration.created_at} for c in rows])
