from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from accounts.models import User
from accounts.permissions import can
from clients.services import visible_clients

from . import services
from .models import Task
from .serializers import TaskSerializer


class TaskViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """Topic permissions are applied row by row in services.visible_tasks and _need_write."""

    write_feature = None
    open_write = True
    serializer_class = TaskSerializer
    filterset_fields = {
        "client": ["exact"], "topic": ["exact", "in"], "status": ["exact"], "priority": ["exact"], "platform": ["exact"],
        "initiated_on": ["exact"], "assigned_to": ["exact"], "transaction__method": ["exact"], "created_at": ["date__gte", "date__lte"],
    }
    search_fields = ["=id", "title", "client__first_name", "client__last_name", "client__email"]
    ordering_fields = ["id", "created_at", "status", "priority", "client", "transaction__amount_requested"]

    def get_queryset(self):
        queryset = services.visible_tasks(self.request.user).select_related(
            "client__country", "client__city", "client__manager", "account__group", "platform", "assigned_to", "created_by", "processed_by",
            "transaction__method", "transaction__from_account__platform", "transaction__to_account__platform", "document__type",
            "document__country", "document__city", "document__country_of_issue", "payment_method",
        )
        is_open = self.request.query_params.get("open")
        if is_open == "1":
            queryset = queryset.filter(status__in=Task.OPEN)
        elif is_open == "0":
            queryset = queryset.exclude(status__in=Task.OPEN)
        card = self.request.query_params.get("card")
        if card in ("0", "1"):
            match = {"transaction__method__name__iexact": "Credit Card"}
            queryset = queryset.filter(**match) if card == "1" else queryset.exclude(**match)
        return queryset

    def _need_write(self, topic, silent=False):
        name = services.SILENT_FEATURE.get(topic) if silent else services.TOPIC_FEATURE[topic]
        if name is None:
            raise PermissionDenied("This kind of task cannot be settled silently.")
        if not can(self.request.user, name, 1 if silent else 2):
            raise PermissionDenied(f"You need the '{name}' permission.")

    def perform_create(self, serializer):
        data = dict(serializer.validated_data)
        client, topic = data.pop("client"), data.pop("topic")
        self._need_write(topic)
        if not visible_clients(self.request.user).filter(pk=client.pk).exists():
            raise PermissionDenied("You do not have access to this client.")
        serializer.instance = services.create_task(client, topic, self.request.user, **data)

    def perform_update(self, serializer):
        self._need_write(serializer.instance.topic)
        allowed = {"priority", "note", "title", "confirmation_image"}
        if set(serializer.validated_data) - allowed:
            raise ValidationError("Only title, note, priority and the confirmation image can be edited.")
        serializer.save()

    @action(detail=False)
    def overview(self, request):
        return Response(services.dashboard_overview(request.user))

    @action(detail=True, methods=["post"])
    def set_status(self, request, pk=None):
        task, silent = self.get_object(), bool(request.data.get("silent"))
        self._need_write(task.topic)
        if silent:
            self._need_write(task.topic, silent=True)
        services.set_status(task.pk, request.data.get("status"), request.user, request.data.get("reason", ""), silent)
        return Response(self.get_serializer(self.get_queryset().get(pk=task.pk)).data)

    @action(detail=True, methods=["post"])
    def reassign(self, request, pk=None):
        task = self.get_object()
        self._need_write(task.topic)
        target = User.objects.filter(pk=request.data.get("assigned_to"), is_active=True, is_deleted=False).first()
        if target is None:
            raise ValidationError({"assigned_to": "Choose an active employee."})
        return Response(self.get_serializer(services.reassign(task, request.user, target)).data)
