from rest_framework import serializers

from .models import CustomReport, Notification, ReportAccess, TableConfig


class ReportAccessSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReportAccess
        fields = ["id", "employee", "department", "level"]

    def validate(self, attrs):
        if bool(attrs.get("employee")) == bool(attrs.get("department")):
            raise serializers.ValidationError("Give either an employee or a department.")
        return attrs


class CustomReportSerializer(serializers.ModelSerializer):
    owner_name = serializers.CharField(source="owner.name", read_only=True)
    access_level = serializers.SerializerMethodField()
    is_favorite = serializers.SerializerMethodField()
    access = ReportAccessSerializer(many=True, read_only=True)

    class Meta:
        model = CustomReport
        fields = ["id", "name", "access_level", "owner_name", "created_at", "is_favorite", "widgets", "access"]

    def get_access_level(self, obj):
        from .services import can_write_report

        user = self.context["request"].user
        return "Owner" if obj.owner_id == user.pk else "Write" if can_write_report(user, obj) else "Read"

    def get_is_favorite(self, obj):
        return any(u.pk == self.context["request"].user.pk for u in obj.favorites.all())

    def validate_widgets(self, value):
        if not isinstance(value, list) or len(value) > 50 or not all(isinstance(w, dict) and w.get("type") for w in value):
            raise serializers.ValidationError("Widgets must be a list of at most 50 widgets with a type.")
        return value


class TableConfigSerializer(serializers.ModelSerializer):
    class Meta:
        model = TableConfig
        fields = ["table", "columns"]


class NotificationSerializer(serializers.ModelSerializer):
    client = serializers.IntegerField(source="reminder.client_id", default=None, read_only=True)

    class Meta:
        model = Notification
        fields = ["id", "kind", "text", "task", "reminder", "client", "read", "created_at"]
        read_only_fields = ["kind", "text", "task", "reminder"]
