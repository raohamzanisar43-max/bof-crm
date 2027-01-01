from django.db.models import Count, Q
from django.db.models.functions import ExtractHour
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.generics import RetrieveUpdateAPIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from . import services
from .models import Department, EmployeeComment, EmployeeLog, Feature, LoginHistory, User
from .serializers import (
    DepartmentPermissionSerializer, DepartmentSerializer, EmployeeCommentSerializer, EmployeeLogSerializer,
    EmployeeSerializer, FeatureSerializer, LoginHistorySerializer, ProfileSerializer,
)


class LoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get_authenticate_header(self, request):
        return "Bearer"  # keeps failed logins at 401 instead of 403

    def post(self, request):
        data = request.data
        return Response(
            services.login(request, str(data.get("username", "")), str(data.get("password", "")), data.get("code", ""))
        )


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            RefreshToken(request.data.get("refresh", "")).blacklist()
        except TokenError:
            pass
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(RetrieveUpdateAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = ProfileSerializer

    def get_object(self):
        return self.request.user


class TwoFactorView(APIView):
    """POST {"step": "start" | "enable" | "disable" | "check", "code": "123456"}"""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        step, code, user = request.data.get("step"), request.data.get("code", ""), request.user
        if step == "start":
            return Response(services.start_2fa(user))
        if step == "enable":
            services.enable_2fa(user, code)
        elif step == "disable":
            services.disable_2fa(user, code)
        elif step == "check":
            return Response({"valid": bool(user.totp_enabled and services.totp_valid(user.totp_secret, code))})
        else:
            raise ValidationError({"step": "Unknown step."})
        return Response({"enabled": user.totp_enabled})


class EmployeeViewSet(viewsets.ModelViewSet):
    feature = "Employee List"
    write_feature = "Operators List: Edit Operator"
    action_features = {
        "create": ("New Operator Button", 1),
        "destroy": ("Operators List: Delete Operator", 1),
        "options_list": ([], 1),
    }
    queryset = User.objects.select_related("country", "city", "supervisor", "created_by", "edited_by").prefetch_related(
        "departments", "languages"
    )
    serializer_class = EmployeeSerializer
    filterset_fields = ["role", "is_active", "is_deleted", "departments"]
    search_fields = ["first_name", "last_name", "email", "username", "phone"]
    ordering_fields = ["id", "first_name", "email", "role", "date_joined", "edited_at", "username"]

    def get_permissions(self):
        return [IsAuthenticated()] if self.action == "options_list" else super().get_permissions()

    def _check_escalation(self, serializer):
        """Only superusers may hand out a department they are not in themselves."""
        actor = self.request.user
        wanted = serializer.validated_data.get("departments")
        if wanted is not None and not actor.is_superuser:
            kept = set(serializer.instance.departments.all()) if serializer.instance else set()
            if set(wanted) - set(actor.departments.all()) - kept:
                raise ValidationError({"departments": "You can only assign departments you belong to."})

    def perform_create(self, serializer):
        self._check_escalation(serializer)
        user = serializer.save(created_by=self.request.user)
        services.log_employee(user, self.request.user, "Employee created")

    def perform_update(self, serializer):
        target, actor = serializer.instance, self.request.user
        if target.is_superuser and not actor.is_superuser:
            raise ValidationError("Only a superuser can edit this employee.")
        needs = {
            "password": "Change Operator Password", "email": "Change Operator Email", "username": "Change Operator Username",
        }
        from .permissions import can

        for field, name in needs.items():
            value = serializer.validated_data.get(field)
            if value and value != getattr(target, field) and not can(actor, name, 1):
                raise ValidationError({field: f"You need the '{name}' permission."})
        self._check_escalation(serializer)
        changed = [f for f in serializer.validated_data if f != "password"]
        user = serializer.save(edited_by=actor)
        if "password" in self.request.data:
            changed.append("password")
        services.log_employee(user, actor, f"Updated: {', '.join(changed)}")

    def perform_destroy(self, instance):
        if instance.is_superuser and not self.request.user.is_superuser:
            raise ValidationError("Only a superuser can delete this employee.")
        services.delete_employee(instance, self.request.user)

    @action(detail=False, url_path="options")
    def options_list(self, request):
        """id + name for every manager dropdown."""
        return Response([{"id": u.id, "name": u.name} for u in User.objects.filter(is_deleted=False, is_active=True)])

    @action(detail=True, methods=["post"])
    def set_status(self, request, pk=None):
        target = self.get_object()
        if target.is_superuser and not request.user.is_superuser:
            raise ValidationError("Only a superuser can change this employee.")
        services.set_employee_status(target, request.user, bool(request.data.get("active")))
        return Response(self.get_serializer(target).data)

    @action(detail=True, methods=["post"])
    def duplicate(self, request, pk=None):
        data = EmployeeSerializer(data={k: request.data.get(k) for k in ("username", "email", "password")})
        data.is_valid(raise_exception=True)
        source = self.get_object()
        if not request.user.is_superuser and set(source.departments.all()) - set(request.user.departments.all()):
            raise ValidationError("You can only duplicate employees of departments you belong to.")
        copy = services.duplicate_employee(
            source, request.user, request.data["username"], request.data.get("email", ""), request.data["password"]
        )
        return Response(self.get_serializer(copy).data, status=201)


class EmployeeCommentViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    feature = "Employee List"
    queryset = EmployeeComment.objects.select_related("author")
    serializer_class = EmployeeCommentSerializer
    filterset_fields = ["employee"]

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)


class EmployeeLogViewSet(viewsets.ReadOnlyModelViewSet):
    feature = "Employee List"
    queryset = EmployeeLog.objects.select_related("created_by")
    serializer_class = EmployeeLogSerializer
    filterset_fields = ["employee"]


class DepartmentViewSet(viewsets.ModelViewSet):
    feature = "Departments"
    serializer_class = DepartmentSerializer
    filterset_fields = ["type", "disabled"]
    search_fields = ["name"]
    ordering_fields = ["id", "name", "managers_count", "employees_count", "disabled"]

    def get_queryset(self):
        live = Q(employees__is_deleted=False)
        return Department.objects.filter(deleted=False).annotate(
            managers_count=Count("employees", filter=live & Q(employees__role=User.Role.MANAGER), distinct=True),
            employees_count=Count("employees", filter=live & Q(employees__role=User.Role.EMPLOYEE), distinct=True),
        ).order_by("name")

    def perform_destroy(self, instance):
        if instance.employees.filter(is_deleted=False).exists():
            raise ValidationError("Move the employees to another department first.")
        instance.deleted = True
        instance.name = f"{instance.name} [deleted {instance.pk}]"[:120]
        instance.save(update_fields=["deleted", "name"])

    @action(detail=True, methods=["post"])
    def duplicate(self, request, pk=None):
        return Response(DepartmentSerializer(services.duplicate_department(self.get_object())).data, status=201)

    @action(detail=True, methods=["get", "post"])
    def permissions(self, request, pk=None):
        department = self.get_object()
        if request.method == "POST":
            row = DepartmentPermissionSerializer(data=request.data)
            row.is_valid(raise_exception=True)
            if not request.user.is_superuser and department in request.user.departments.all():
                raise ValidationError("You cannot change the permissions of your own department.")
            services.set_permission(department, row.validated_data["feature"], row.validated_data["level"])
        return Response(DepartmentPermissionSerializer(department.permissions.all(), many=True).data)


class FeatureViewSet(viewsets.ReadOnlyModelViewSet):
    feature = "Departments"
    queryset = Feature.objects.all()
    serializer_class = FeatureSerializer
    pagination_class = None


class LoginHistoryViewSet(viewsets.ReadOnlyModelViewSet):
    feature = "Login Reporting"
    queryset = LoginHistory.objects.all()
    serializer_class = LoginHistorySerializer
    filterset_fields = {"side": ["exact"], "success": ["exact"], "ip": ["exact"], "subject_id": ["exact"], "time": ["date__gte", "date__lte"]}
    search_fields = ["name", "ip", "details"]
    ordering_fields = ["time", "name", "ip", "action"]

    @action(detail=False)
    def hourly(self, request):
        rows = (
            self.filter_queryset(self.get_queryset()).order_by().annotate(hour=ExtractHour("time")).values("hour")
            .annotate(count=Count("id")).order_by("hour")
        )
        counts = {r["hour"]: r["count"] for r in rows}
        return Response([{"label": f"{h:02d}:00", "count": counts.get(h, 0)} for h in range(24)])
