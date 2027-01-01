from django.db import transaction
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from . import services
from .models import Notification, TableConfig
from .serializers import CustomReportSerializer, NotificationSerializer, ReportAccessSerializer, TableConfigSerializer


class SalesDashboardView(APIView):
    feature = "Sales Dashboard Page"
    parts = {"overview": services.sales_dashboard, "money": services.money_chart, "conversion": services.conversion_chart}

    def get(self, request, part="overview"):
        return Response(self.parts.get(part, services.sales_dashboard)(request.user, request.query_params))


class CustomReportViewSet(viewsets.ModelViewSet):
    feature = "Custom Reporting"
    write_feature = None
    open_write = True
    action_features = {"create": ("Custom Reporting", 1)}
    serializer_class = CustomReportSerializer
    search_fields = ["name", "owner__first_name"]
    ordering_fields = ["id", "name", "created_at"]

    def get_queryset(self):
        return services.reports_for(self.request.user, self.request.query_params.get("tab", "all"))

    def _need_write(self, report):
        if not services.can_write_report(self.request.user, report):
            raise PermissionDenied("You only have read access to this report.")

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)

    def perform_update(self, serializer):
        self._need_write(serializer.instance)
        serializer.save()

    def perform_destroy(self, instance):
        if instance.owner_id != self.request.user.pk and not self.request.user.is_superuser:
            raise PermissionDenied("Only the owner can delete this report.")
        instance.delete()

    @action(detail=False)
    def sources(self, request):
        return Response(services.source_list(request.user))

    @action(detail=False, methods=["post"])
    def preview(self, request):
        return Response(services.run_widget(request.user, request.data.get("widget") or {}, request.data.get("filters") or []))

    @action(detail=True, methods=["post"])
    def favorite(self, request, pk=None):
        report = self.get_object()
        (report.favorites.add if request.data.get("favorite") else report.favorites.remove)(request.user)
        return Response({"favorite": bool(request.data.get("favorite"))})

    @action(detail=True, methods=["post"])
    def duplicate(self, request, pk=None):
        report = self.get_object()
        copy = type(report).objects.create(name=(request.data.get("name") or f"{report.name} (copy)")[:120], owner=request.user, widgets=report.widgets)
        return Response(self.get_serializer(copy).data, status=201)

    @action(detail=True, methods=["post"])
    def share(self, request, pk=None):
        report = self.get_object()
        if report.owner_id != request.user.pk and not request.user.is_superuser:
            raise PermissionDenied("Only the owner can share this report.")
        rows = ReportAccessSerializer(data=request.data.get("access", []), many=True)
        rows.is_valid(raise_exception=True)
        with transaction.atomic():
            report.access.all().delete()
            rows.save(report=report)
        return Response(rows.data)


class TableConfigView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, table):
        row = TableConfig.objects.filter(user=request.user, table=table).first()
        return Response({"table": table, "columns": row.columns if row else []})

    def put(self, request, table):
        data = TableConfigSerializer(data={"table": table, "columns": request.data.get("columns")})
        data.is_valid(raise_exception=True)
        TableConfig.objects.update_or_create(user=request.user, table=table, defaults={"columns": data.validated_data["columns"]})
        return Response(data.data)

    def delete(self, request, table):
        TableConfig.objects.filter(user=request.user, table=table).delete()
        return Response(status=204)


class NotificationViewSet(mixins.ListModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = NotificationSerializer
    filterset_fields = ["read", "kind"]

    def get_queryset(self):
        return Notification.objects.filter(user=self.request.user).select_related("reminder")

    @action(detail=False)
    def center(self, request):
        return Response(services.notification_center(request.user))

    @action(detail=False, methods=["post"])
    def clear(self, request):
        return Response({"updated": self.get_queryset().filter(read=False).update(read=True)})
