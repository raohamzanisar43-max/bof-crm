from django.db.models import Count
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from . import services
from .models import (
    BlacklistedIP, ChatSetting, City, CompanyImage, Country, Currency, DocumentType, EmailDefault, EmailType, KYCRule,
    Language, Lookup, Region, Whitelabel,
)
from .serializers import (
    BlacklistedIPSerializer, ChatSettingSerializer, CitySerializer, CompanyImageSerializer, CountrySerializer,
    CurrencySerializer, DocumentTypeSerializer, EmailDefaultSerializer, EmailTypeSerializer, KYCRuleSerializer,
    LanguageSerializer, LookupSerializer, RegionSerializer, WhitelabelSerializer,
)


class SettingsView(APIView):
    feature = "Config"

    def get(self, request):
        return Response(services.all_settings())

    def patch(self, request):
        services.save_settings(request.data)
        return Response(services.all_settings())


class TestSmtpView(APIView):
    feature = "Config"

    def post(self, request):
        services.test_smtp()
        return Response({"detail": "SMTP connection succeeded."})


class ResetColorsView(APIView):
    feature = "Config"

    def post(self, request):
        services.reset_branding_colors()
        return Response(services.all_settings())


class LookupsView(APIView):
    """Everything the dropdowns need, in one call."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        from accounts.models import Department
        from clients.models import Client, Tag
        from funding.models import TransactionType
        from tasks.models import Task
        from trading.models import AccountGroup, AccountType, Platform

        def choices(c):
            return [{"id": v, "name": v} for v in c.values]  # the stored text is the text users see

        def rows(qs, *fields):
            return list(qs.values("id", *fields))

        return Response({
            "countries": rows(Country.objects.filter(enabled=True), "name", "symbol", "phone_code", "region"),
            "languages": [{"id": x.id, "name": x.full_name} for x in Language.objects.filter(enabled=True)],
            "currencies": rows(Currency.objects.filter(enabled=True), "name"),
            "regions": rows(Region.objects.all(), "name"),
            "time_zones": services.time_zones(),
            "platforms": rows(Platform.objects.all(), "name"),
            "groups": rows(AccountGroup.objects.filter(enabled=True), "name", "platform_id"),
            "account_types": rows(AccountType.objects.filter(enabled=True), "name", "platform_id", "is_demo"),
            "departments": rows(Department.objects.filter(deleted=False), "name"),
            "tags": rows(Tag.objects.filter(deleted=False), "name", "color"),
            "document_types": rows(DocumentType.objects.filter(deleted=False, enabled=True), "name", "form_type", "used_as", "required_fields"),
            "kyc_rules": rows(KYCRule.objects.filter(deleted=False), "name"),
            "email_types": rows(EmailType.objects.filter(enabled=True), "name", "trigger"),
            "transaction_types": rows(TransactionType.objects.filter(disabled=False), "name", "kind"),
            "whitelabels": rows(Whitelabel.objects.all(), "name"),
            "lookups": LookupSerializer(Lookup.objects.filter(deleted=False), many=True).data,
            "client_states": choices(Client.State),
            "lead_statuses": choices(Client.LeadStatus),
            "client_statuses": choices(Client.ClientStatus),
            "images": {i.slot: request.build_absolute_uri(i.file.url) for i in CompanyImage.objects.all()},
            "company_name": services.get_setting("company_name"),
            "session_life_time": services.get_setting("session_life_time"),
            "task_topics": choices(Task.Topic),
            "task_types": choices(Task.Type),
            "task_statuses": choices(Task.Status),
            "task_priorities": choices(Task.Priority),
        })


class ConfigViewSet(viewsets.ModelViewSet):
    feature = "Config"


class CountryViewSet(ConfigViewSet):
    queryset = Country.objects.annotate(total_cities=Count("cities")).order_by("name")
    serializer_class = CountrySerializer
    filterset_fields = ["region", "enabled"]
    search_fields = ["name", "symbol", "phone_code"]


class CityViewSet(ConfigViewSet):
    queryset = City.objects.select_related("country")
    serializer_class = CitySerializer
    filterset_fields = ["country"]
    search_fields = ["name", "country__name"]

    def get_permissions(self):
        return [IsAuthenticated()] if self.action == "list" else super().get_permissions()


class RegionViewSet(ConfigViewSet):
    queryset = Region.objects.all()
    serializer_class = RegionSerializer
    search_fields = ["name"]


class LanguageViewSet(ConfigViewSet):
    queryset = Language.objects.order_by("id")
    serializer_class = LanguageSerializer
    http_method_names = ["get", "patch", "head", "options"]


class CurrencyViewSet(ConfigViewSet):
    action_features = {"create": ("Add New Currency", 1), "partial_update": ("Edit Currency", 1), "update": ("Edit Currency", 1)}
    queryset = Currency.objects.order_by("id")
    serializer_class = CurrencySerializer
    search_fields = ["name", "description"]

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user.name, edited_by=self.request.user.name)

    def perform_update(self, serializer):
        serializer.save(edited_by=self.request.user.name)


class CompanyImageViewSet(ConfigViewSet):
    queryset = CompanyImage.objects.order_by("slot")
    serializer_class = CompanyImageSerializer
    http_method_names = ["get", "post", "head", "options"]

    def perform_create(self, serializer):
        slot = serializer.validated_data["slot"]
        serializer.instance = CompanyImage.objects.filter(slot=slot).first()
        serializer.save()


class SoftDeleteMixin:
    def perform_destroy(self, instance):
        instance.deleted = True
        instance.save(update_fields=["deleted"])


class DocumentTypeViewSet(SoftDeleteMixin, ConfigViewSet):
    queryset = DocumentType.objects.filter(deleted=False)
    serializer_class = DocumentTypeSerializer
    filterset_fields = ["form_type", "enabled", "used_as"]
    search_fields = ["name", "alias", "sub_type"]

    @action(detail=False, methods=["post"])
    def reorder(self, request):
        services.reorder(self.get_queryset(), request.data.get("ids", []))
        return Response({"detail": "Order saved."})


class KYCRuleViewSet(SoftDeleteMixin, ConfigViewSet):
    queryset = KYCRule.objects.filter(deleted=False).prefetch_related("countries").order_by("id")
    serializer_class = KYCRuleSerializer
    search_fields = ["name"]


class EmailTypeViewSet(ConfigViewSet):
    queryset = EmailType.objects.order_by("id")
    serializer_class = EmailTypeSerializer
    filterset_fields = ["trigger", "enabled"]
    search_fields = ["name", "subject"]

    @action(detail=True, methods=["post"])
    def duplicate(self, request, pk=None):
        row = self.get_object()
        row.pk, row.name = None, f"{row.name} (copy)"[:100]
        row.save()
        return Response(self.get_serializer(row).data, status=201)


class EmailDefaultViewSet(ConfigViewSet):
    queryset = EmailDefault.objects.order_by("id")
    serializer_class = EmailDefaultSerializer
    search_fields = ["name", "description"]


class BlacklistedIPViewSet(ConfigViewSet):
    queryset = BlacklistedIP.objects.order_by("-created_at")
    serializer_class = BlacklistedIPSerializer
    search_fields = ["ip"]


class WhitelabelViewSet(ConfigViewSet):
    feature = "Access WhiteLabel CRM Button"
    queryset = Whitelabel.objects.select_related("client").order_by("id")
    serializer_class = WhitelabelSerializer
    filterset_fields = ["managed", "client"]
    search_fields = ["name"]


class ChatSettingViewSet(ConfigViewSet):
    queryset = ChatSetting.objects.select_related("whitelabel").order_by("id")
    serializer_class = ChatSettingSerializer
    search_fields = ["chat_name", "whitelabel__name"]
