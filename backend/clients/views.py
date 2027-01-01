from datetime import timedelta

from django.db.models import Count, Exists, OuterRef, Q
from django.http import HttpResponse
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from accounts.models import User
from accounts.permissions import can

from . import services
from .models import (
    ActivityLog, Application, Client, Comment, Communication, Document, LeadList, Reminder, SearchProfile, Tag, TagLog,
)
from .serializers import (
    ActivityLogSerializer, ApplicationSerializer, ClientListSerializer, ClientSerializer, CommentSerializer,
    CommunicationSerializer, DocumentSerializer, LeadListSerializer, ReminderSerializer, SearchProfileSerializer, TagLogSerializer,
    TagSerializer,
)

CLIENTS = "Client Portal Credentials"  # the old CRM's page permission for Clients List / Client Center


class ClientScopedMixin:
    """Rows of clients the employee is not allowed to see never leave the API."""

    client_field = "client"

    def get_queryset(self):
        visible = services.visible_clients(self.request.user)
        return super().get_queryset().filter(**{f"{self.client_field}__in": visible})

    def check_client(self, serializer):
        client = serializer.validated_data.get(self.client_field)
        if client and not services.visible_clients(self.request.user).filter(pk=client.pk).exists():
            raise PermissionDenied("You do not have access to this client.")

    def perform_create(self, serializer):
        self.check_client(serializer)
        serializer.save(**self.create_extra())

    def perform_update(self, serializer):
        self.check_client(serializer)
        serializer.save()

    def create_extra(self):
        return {}


class ClientViewSet(viewsets.ModelViewSet):
    feature = CLIENTS
    action_features = {
        "create": ("New Client Page - Single Client Form", 1),
        "search": ("Global Search Filter", 1),
        "convert": ("Convert Lead To Client", 1),
        "disable": ("Disable Client", 1),
        "verify": ("Manual Verification", 1),
        "welcome": ("Send Welcome Email", 1),
        "portal": ("CC: Profile: View Client Portal Button", 1),
        "portal_password": ("Client Portal Access Reset", 1),
        "template": ("New Client Page - Bulk Import", 1),
        "import_excel": ("New Client Page - Bulk Import", 1),
        "set_ib": ("IB Details Card", 2),
    }
    filter_backends = []  # filtering and ordering are done in services.filter_clients / get_queryset
    sortable = {
        "id", "first_name", "last_name", "email", "phone", "state", "lead_status", "client_status", "created_at", "last_login",
        "first_login", "first_deposit_at", "first_deposit_amount", "source",
    }

    def get_serializer_class(self):
        return ClientListSerializer if self.action == "list" else ClientSerializer

    def get_queryset(self):
        from trading.models import TradingAccount

        pamm = TradingAccount.objects.filter(client=OuterRef("pk"))
        queryset = (
            services.visible_clients(self.request.user)
            .select_related("country", "city", "manager", "ib_campaign", "ib_parent", "whitelabel", "sales_status_set_by", "verified_by")
            .prefetch_related("tags")
            .annotate(
                has_reminder=Exists(Reminder.objects.filter(client=OuterRef("pk"), status=Reminder.Status.PENDING)),
                has_referrals=Exists(Client.objects.filter(ib_parent=OuterRef("pk"))),
                has_pamm_accounts=Exists(pamm.filter(is_pamm_trader=True)),
                has_pamm_investor_accounts=Exists(pamm.filter(platform__is_pamm=True)),
            )
        )
        if self.action == "list":
            queryset = services.filter_clients(queryset, self.request.query_params)
            search = self.request.query_params.get("search")
            if search:
                queryset = queryset.filter(
                    Q(first_name__icontains=search) | Q(last_name__icontains=search) | Q(email__icontains=search) | Q(phone__icontains=search)
                )
            ordering = self.request.query_params.get("ordering", "-id")
            queryset = queryset.order_by(ordering if ordering.lstrip("-") in self.sortable else "-id")
        return queryset

    def perform_create(self, serializer):
        serializer.instance = services.create_client(dict(serializer.validated_data), self.request.user)

    def perform_update(self, serializer):
        user, data = self.request.user, serializer.validated_data
        guarded = {
            "email": "Edit Client Email", "manager": "Edit Sales Manager", "kyc_rule": "Update Client KYC Rule",
            "expert_trader": "Trader Experts", "experts_follower": "Trader Follower", "is_pamm_trader": "Enable PAMM Trader",
            "ib_parent": "IB Details Card", "ib_campaign": "IB Details Card",
        }
        for field, name in guarded.items():
            if field in data and not can(user, name, 1):
                raise PermissionDenied(f"You need the '{name}' permission.")
        data.pop("open_platform", None)
        serializer.instance = services.update_client(serializer.instance, data, user)

    def perform_destroy(self, instance):
        services.set_deleted(instance, self.request.user, True)

    def _done(self, client):
        return Response(ClientSerializer(self.get_queryset().get(pk=client.pk), context=self.get_serializer_context()).data)

    @action(detail=False)
    def search(self, request):
        found = services.global_search(
            self.get_queryset(), request.query_params.get("field", ""), request.query_params.get("condition", "contains"),
            request.query_params.get("q", "").strip(),
        )
        return Response([{"id": c.pk, "name": c.name, "email": c.email, "state": c.state} for c in found])

    @action(detail=True, methods=["post"])
    def convert(self, request, pk=None):
        client = self.get_object()
        services.convert_lead(client, request.user)
        return self._done(client)

    @action(detail=True, methods=["post"])
    def restore(self, request, pk=None):
        client = self.get_object()
        services.set_deleted(client, request.user, False)
        return self._done(client)

    @action(detail=True, methods=["post"])
    def remove(self, request, pk=None):
        if not request.user.is_superuser:
            raise PermissionDenied("Only an administrator can remove a client permanently.")
        services.remove_from_crm(self.get_object())
        return Response(status=204)

    @action(detail=True, methods=["post"])
    def disable(self, request, pk=None):
        client = self.get_object()
        services.set_disabled(client, request.user, bool(request.data.get("disabled")))
        return self._done(client)

    @action(detail=True, methods=["post"])
    def verify(self, request, pk=None):
        client = self.get_object()
        services.force_verify(client, request.user, bool(request.data.get("verified")))
        return self._done(client)

    @action(detail=True)
    def kyc(self, request, pk=None):
        return Response(services.kyc_progress(self.get_object()))

    @action(detail=True, methods=["post"])
    def welcome(self, request, pk=None):
        return Response(CommunicationSerializer(services.send_welcome(self.get_object(), request.user)).data)

    @action(detail=True, methods=["post"])
    def portal(self, request, pk=None):
        write = can(request.user, "CC: Profile: View Client Portal Button", 2)
        return Response({"url": services.portal_link(self.get_object(), request.user, write)})

    @action(detail=True, methods=["post"])
    def portal_password(self, request, pk=None):
        services.set_portal_password(self.get_object(), request.user, request.data.get("password") or None)
        return Response({"detail": "Password updated and emailed to the client."})

    @action(detail=True, methods=["post"])
    def set_ib(self, request, pk=None):
        from ibs.services import set_ib

        client = self.get_object()
        set_ib(client, request.user, bool(request.data.get("is_ib")))
        return self._done(client)

    @action(detail=True)
    def totals(self, request, pk=None):
        from funding.services import client_totals

        return Response(client_totals(self.get_object()))

    @action(detail=False, methods=["post"])
    def bulk(self, request):
        """{"ids": [...], "action": "manager|tags_add|tags_remove|convert|delete", "value": ...}"""
        clients = list(self.get_queryset().filter(pk__in=request.data.get("ids", [])))
        kind, value, user = request.data.get("action"), request.data.get("value"), request.user
        needs = {"manager": "Edit Sales Manager", "convert": "Convert Lead To Client"}.get(kind)
        if needs and not can(user, needs, 1):
            raise PermissionDenied(f"You need the '{needs}' permission.")
        if kind == "manager":
            manager = User.objects.filter(pk=value, is_active=True, is_deleted=False).first()
            if not manager:
                raise ValidationError({"value": "Choose an active employee."})
            for client in clients:
                services.update_client(client, {"manager": manager}, user)
        elif kind in ("tags_add", "tags_remove"):
            services.bulk_tag(clients, value or [], user, add=kind == "tags_add")
        elif kind == "convert":
            for client in clients:
                if client.state == Client.State.LEAD:
                    services.convert_lead(client, user)
        elif kind == "delete":
            for client in clients:
                services.set_deleted(client, user, True)
        else:
            raise ValidationError({"action": "Unknown action."})
        return Response({"updated": len(clients)})

    @action(detail=False)
    def template(self, request):
        response = HttpResponse(
            services.import_template(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        )
        response["Content-Disposition"] = 'attachment; filename="clients_template.xlsx"'
        return response

    @action(detail=False, methods=["post"])
    def import_excel(self, request):
        if "file" not in request.FILES:
            raise ValidationError({"file": "Choose an .xlsx file."})
        manager = User.objects.filter(pk=request.data.get("manager") or 0, is_active=True).first()
        return Response(services.import_clients(request.FILES["file"], request.data.get("name", ""), request.user, manager), status=201)


class TagViewSet(viewsets.ModelViewSet):
    write_feature = "New Tag"
    serializer_class = TagSerializer
    search_fields = ["name", "group_name"]
    ordering_fields = ["id", "name", "created_at", "clients_count"]

    def get_queryset(self):
        user = self.request.user
        queryset = Tag.objects.filter(deleted=False).select_related("owner").annotate(
            clients_count=Count("clients", filter=Q(clients__deleted=False))
        ).order_by("-id")
        scope = self.request.query_params.get("scope", "mine" if self.action == "list" else "all")
        if scope == "all" and can(user, "All Tags"):
            return queryset
        if scope in ("all", "department") and can(user, "Department Tags"):
            return queryset.filter(owner__departments__in=user.departments.all()).distinct()
        return queryset.filter(owner=user)

    def perform_create(self, serializer):
        tag = serializer.save(owner=self.request.user)
        TagLog.objects.create(created_by=self.request.user, note=f"Tag created: {tag.name}")

    def perform_destroy(self, instance):
        instance.deleted = True
        TagLog.objects.create(created_by=self.request.user, note=f"Tag deleted: {instance.name}")
        instance.name = f"{instance.name[:80]} [deleted {instance.pk}]"
        instance.save(update_fields=["deleted", "name"])

    @action(detail=True, methods=["post"])
    def clients(self, request, pk=None):
        """{"ids": [...], "add": true}"""
        ids = request.data.get("ids", [])
        found = list(services.visible_clients(request.user).filter(pk__in=ids))
        return Response({"updated": services.bulk_tag(found, [self.get_object().name], request.user, bool(request.data.get("add", True)))})

    @action(detail=False, methods=["post"])
    def reassign(self, request):
        owner = User.objects.filter(pk=request.data.get("owner"), is_active=True).first()
        if not owner:
            raise ValidationError({"owner": "Choose an active employee."})
        count = Tag.objects.filter(pk__in=self.get_queryset().filter(pk__in=request.data.get("ids", [])).values("pk")).update(owner=owner)
        TagLog.objects.create(created_by=request.user, note=f"Reassigned {count} tag(s) to {owner.name}")
        return Response({"updated": count})


class TagLogViewSet(viewsets.ReadOnlyModelViewSet):
    feature = "All Tags"
    queryset = TagLog.objects.select_related("created_by")
    serializer_class = TagLogSerializer
    search_fields = ["note"]


class CommentViewSet(ClientScopedMixin, viewsets.ModelViewSet):
    feature = CLIENTS
    action_features = {
        "create": ("Comments New", 1), "update": ("CC: Comments Edit", 1), "partial_update": ("CC: Comments Edit", 1),
        "destroy": ("CC: Comments Delete", 1),
    }
    queryset = Comment.objects.select_related("created_by")
    serializer_class = CommentSerializer
    filterset_fields = ["client"]
    search_fields = ["text"]

    def create_extra(self):
        return {"created_by": self.request.user}

    def _own(self, comment):
        if comment.created_by != self.request.user and not self.request.user.is_superuser:
            raise PermissionDenied("You can only change your own comments.")

    def perform_update(self, serializer):
        self._own(serializer.instance)
        super().perform_update(serializer)

    def perform_destroy(self, instance):
        self._own(instance)
        instance.delete()


class ReminderViewSet(ClientScopedMixin, viewsets.ModelViewSet):
    feature = CLIENTS
    action_features = {
        "create": ("CC: Reminders New", 1), "update": ("CC: Reminders Edit", 1), "partial_update": ("CC: Reminders Edit", 1),
        "complete": ("CC: Reminders Edit", 1), "bulk": ("CC: Reminders Edit", 1), "destroy": ("CC: Reminders Delete", 1),
    }
    queryset = Reminder.objects.select_related("client", "remind_to", "created_by", "outcome_type", "outcome_status").prefetch_related("client__tags")
    serializer_class = ReminderSerializer
    filterset_fields = {"client": ["exact"], "remind_to": ["exact"], "status": ["exact"], "outcome_status": ["exact"], "remind_at": ["date__gte", "date__lte"]}
    search_fields = ["client__first_name", "client__last_name", "client__email", "note"]
    ordering_fields = ["id", "remind_at", "status", "created_at", "client"]

    def create_extra(self):
        return {"created_by": self.request.user}

    def perform_destroy(self, instance):
        instance.status = Reminder.Status.DELETED
        instance.save(update_fields=["status"])
        services.log(instance.client, self.request.user, f"Reminder #{instance.pk} deleted")

    @action(detail=False)
    def overview(self, request):
        return Response(services.reminders_overview(self.filter_queryset(self.get_queryset())))

    @action(detail=True, methods=["post"])
    def complete(self, request, pk=None):
        reminder = self.get_object()
        services.complete_reminder(reminder, request.user, request.data)
        return Response(self.get_serializer(reminder).data)

    @action(detail=False, methods=["post"])
    def bulk(self, request):
        kind, value = request.data.get("action"), request.data.get("value")
        if kind == "delete" and not can(request.user, "CC: Reminders Delete", 1):
            raise PermissionDenied("You need the 'CC: Reminders Delete' permission.")
        if kind == "reassign":
            value = User.objects.filter(pk=value, is_active=True).first()
            if value is None:
                raise ValidationError({"value": "Choose an active employee."})
        if kind == "reschedule":
            value = parse_datetime(str(value))
            if value is None:
                raise ValidationError({"value": "Enter a valid date and time."})
            value = timezone.make_aware(value) if timezone.is_naive(value) else value
        queryset = Reminder.objects.filter(pk__in=self.get_queryset().filter(pk__in=request.data.get("ids", [])).values("pk"))
        return Response({"updated": services.bulk_reminders(queryset, request.user, kind, value)})


class CommunicationViewSet(ClientScopedMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    feature = CLIENTS
    action_features = {"create": (["CC - Custom Email \"Add New Email\"", "Send Email To Client"], 1), "resend": ("CC - Resend Email", 1)}
    queryset = Communication.objects.select_related("client", "initiated_by")
    serializer_class = CommunicationSerializer
    filterset_fields = ["client"]
    search_fields = ["subject"]

    def perform_create(self, serializer):
        self.check_client(serializer)
        data = serializer.validated_data
        client = data["client"]
        serializer.instance = services.send_email(
            client, self.request.user, services.render_template(data["subject"], client), services.render_template(data["body"], client),
            data.get("email_type"), data.get("cc", ""), data.get("bcc", ""), data.get("attachment"),
        )
        services.log(client, self.request.user, f"New Email is Sent for ({client.name})")

    @action(detail=True, methods=["post"])
    def resend(self, request, pk=None):
        return Response(self.get_serializer(services.resend(self.get_object(), request.user)).data)


class DocumentViewSet(ClientScopedMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    feature = "Document"
    action_features = {"create": ("New Documents", 1), "deactivate": ("Deactivate", 1)}
    queryset = Document.objects.select_related("client", "type", "task__processed_by")
    serializer_class = DocumentSerializer
    filterset_fields = {"client": ["exact"], "type": ["exact"], "created_at": ["date__gte", "date__lte"]}
    search_fields = ["client__first_name", "client__last_name", "title", "document_number"]
    ordering_fields = ["id", "created_at", "expiry_date", "status", "client"]

    def get_queryset(self):
        queryset, tab, today = super().get_queryset(), self.request.query_params.get("tab", "all"), timezone.localdate()
        approved = queryset.filter(status=Document.Status.APPROVED)
        current = Q(status__in=[Document.Status.PENDING, Document.Status.APPROVED])
        return {
            "active": queryset.filter(current),
            "inactive": queryset.exclude(current),
            "pending": queryset.filter(status=Document.Status.PENDING),
            "approved": approved,
            "rejected": queryset.filter(status__in=[Document.Status.REJECTED, Document.Status.CANCELED]),
            "expired": approved.filter(expiry_date__lt=today),
            "expiring": approved.filter(expiry_date__gte=today, expiry_date__lte=today + timedelta(days=30)),
        }.get(tab, queryset)

    def perform_create(self, serializer):
        from tasks.services import create_document_task

        self.check_client(serializer)
        create_document_task(serializer.save(), self.request.user)

    @action(detail=True, methods=["post"])
    def deactivate(self, request, pk=None):
        document = self.get_object()
        document.status = Document.Status.CANCELED
        document.save(update_fields=["status"])
        services.log(document.client, request.user, "Document cancelled")
        return Response(self.get_serializer(document).data)


class ApplicationViewSet(ClientScopedMixin, viewsets.ModelViewSet):
    feature = "Application"
    queryset = Application.objects.select_related("client")
    serializer_class = ApplicationSerializer
    filterset_fields = ["client"]
    http_method_names = ["get", "post", "patch", "head", "options"]

    @action(detail=True, methods=["post"])
    def submit(self, request, pk=None):
        from tasks.services import create_application_task

        application = self.get_object()
        create_application_task(application, request.user)
        return Response(self.get_serializer(application).data)


class ActivityLogViewSet(ClientScopedMixin, viewsets.ReadOnlyModelViewSet):
    feature = CLIENTS
    queryset = ActivityLog.objects.select_related("created_by")
    serializer_class = ActivityLogSerializer
    filterset_fields = ["client", "task"]
    search_fields = ["note"]
    ordering_fields = ["id", "created_at"]


class SearchProfileViewSet(viewsets.ModelViewSet):
    feature = CLIENTS
    write_feature = None
    open_write = True
    serializer_class = SearchProfileSerializer
    search_fields = ["name", "description"]

    def get_queryset(self):
        return SearchProfile.objects.filter(created_by=self.request.user).select_related("created_by")

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    @action(detail=True, methods=["post"])
    def duplicate(self, request, pk=None):
        row = self.get_object()
        row.pk, row.name = None, request.data.get("name") or f"{row.name} (copy)"[:100]
        row.save()
        return Response(self.get_serializer(row).data, status=201)


class LeadListViewSet(viewsets.ReadOnlyModelViewSet):
    feature = "New Client Page - Bulk Import"
    queryset = LeadList.objects.select_related("created_by").annotate(clients_count=Count("clients")).order_by("-id")
    serializer_class = LeadListSerializer
    search_fields = ["name"]

    @action(detail=True)
    def clients(self, request, pk=None):
        rows = services.visible_clients(request.user).filter(lead_list=self.get_object())
        return Response([{"id": c.pk, "name": c.name, "email": c.email, "phone": c.phone} for c in rows])
