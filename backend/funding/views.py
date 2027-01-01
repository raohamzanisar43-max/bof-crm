from datetime import timedelta
from decimal import Decimal

from django.db.models import Q, Sum
from django.utils import timezone
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from accounts.permissions import can
from clients.services import visible_clients
from clients.views import ClientScopedMixin
from tasks.services import create_task

from . import services
from .models import ClientPaymentMethod, CompanyWalletEntry, Invoice, InvoicePayment, Transaction
from .serializers import (
    ClientPaymentMethodSerializer, CompanyWalletEntrySerializer, InvoicePaymentSerializer, InvoiceSerializer, TransactionSerializer,
)


class TransactionViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    feature = "New Transaction Page"
    action_features = {"create": ("New Transaction Button", 1)}
    serializer_class = TransactionSerializer
    filterset_fields = {"client": ["exact"], "status": ["exact"], "type": ["exact"], "type__kind": ["exact"], "currency": ["exact"], "created_at": ["date__gte", "date__lte"]}
    search_fields = ["=id", "client__first_name", "client__last_name", "tx_id", "note"]
    ordering_fields = ["id", "created_at", "completed_at", "amount_requested", "status"]

    def get_queryset(self):
        visible = visible_clients(self.request.user)
        queryset = Transaction.objects.filter(client__in=visible).select_related(
            "client", "type", "method", "from_account__platform", "to_account__platform", "created_by")
        if self.request.query_params.get("closed") == "1":
            queryset = queryset.exclude(status=Transaction.Status.PENDING)
        if self.request.query_params.get("account"):
            account = self.request.query_params["account"]
            queryset = queryset.filter(Q(from_account=account) | Q(to_account=account))
        if self.request.query_params.get("instant") == "1":
            queryset = queryset.filter(instant=True, created_at__gte=timezone.now() - timedelta(hours=24))
        return queryset

    def perform_create(self, serializer):
        data, user = dict(serializer.validated_data), self.request.user
        for field in ("client", "to_client"):
            if data.get(field) and not visible_clients(user).filter(pk=data[field].pk).exists():
                raise PermissionDenied("You do not have access to this client.")
        kind = data["type"]
        extra = {"Credit In": "Credit - Credit In", "Credit Out": "Credit - Credit Out"}.get(kind.name)
        if extra and not can(user, extra, 1):
            raise PermissionDenied(f"You need the '{extra}' permission.")
        serializer.instance = services.create_transaction(user, **data)

    def perform_update(self, serializer):
        allowed = {"amount_processed", "commission", "tx_id", "note", "platform_note", "payment_details"}
        changes = {k: v for k, v in serializer.validated_data.items() if k in allowed and v is not None}
        serializer.instance = services.edit_pending(serializer.instance, self.request.user, **changes)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        row = self.get_object()
        services.cancel(row, request.user)
        return Response(self.get_serializer(self.get_queryset().get(pk=row.pk)).data)

    @action(detail=True)
    def same_tx(self, request, pk=None):
        """Other clients that used the same transaction id."""
        row = self.get_object()
        rows = Transaction.objects.filter(tx_id=row.tx_id).exclude(tx_id="").exclude(client=row.client).filter(client__in=visible_clients(request.user))
        return Response([{"client": r.client_id, "task": r.task_id} for r in rows])


class ClientPaymentMethodViewSet(ClientScopedMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    feature = "Payment"
    queryset = ClientPaymentMethod.objects.select_related("client", "type", "task__processed_by")
    serializer_class = ClientPaymentMethodSerializer
    filterset_fields = ["client", "status"]
    search_fields = ["title", "holder_name", "bank_name"]

    def get_queryset(self):
        queryset, tab = super().get_queryset(), self.request.query_params.get("tab")
        if tab == "active":
            return queryset.filter(status__in=["Pending", "Approved"])
        if tab == "inactive":
            return queryset.exclude(status__in=["Pending", "Approved"])
        return queryset

    def perform_create(self, serializer):
        self.check_client(serializer)
        client = serializer.validated_data["client"]
        task = create_task(client, "Payment", self.request.user, title="New Payment Method")
        serializer.save(task=task)


class InvoiceViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """Invoices are issued from the admin or by your billing job; this page shows them, like the old CRM."""

    feature = "Invoices Page Wl"
    queryset = Invoice.objects.select_related("whitelabel")
    serializer_class = InvoiceSerializer
    filterset_fields = ["whitelabel", "status"]
    search_fields = ["=id", "whitelabel__name", "note"]
    ordering_fields = ["id", "date", "amount", "status"]

    @action(detail=False)
    def totals(self, request):
        def total(**f):
            return self.get_queryset().filter(**f).order_by().aggregate(t=Sum("amount"))["t"] or Decimal("0")

        return Response({"total": total(), "paid": total(status="Paid"), "unpaid": total(status="Unpaid"), "unpaid_count": self.get_queryset().filter(status="Unpaid").count()})


class InvoicePaymentViewSet(viewsets.ReadOnlyModelViewSet):
    feature = "Invoices Page Wl"
    queryset = InvoicePayment.objects.select_related("operator")
    serializer_class = InvoicePaymentSerializer
    filterset_fields = ["invoice", "status"]


class CompanyWalletEntryViewSet(viewsets.ReadOnlyModelViewSet):
    feature = "Company Wallet"
    queryset = CompanyWalletEntry.objects.select_related("account")
    serializer_class = CompanyWalletEntrySerializer
    filterset_fields = ["account"]
    search_fields = ["comment", "source"]
