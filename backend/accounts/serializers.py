from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import Department, DepartmentPermission, EmployeeComment, EmployeeLog, Feature, LoginHistory, User
from .permissions import feature_levels


class FeatureSerializer(serializers.ModelSerializer):
    class Meta:
        model = Feature
        fields = ["id", "name", "group", "parent_id_ref", "action_id", "description"]


class DepartmentSerializer(serializers.ModelSerializer):
    managers_count = serializers.IntegerField(read_only=True)
    employees_count = serializers.IntegerField(read_only=True)
    status = serializers.SerializerMethodField()

    class Meta:
        model = Department
        fields = ["id", "name", "type", "disabled", "access_type", "filters", "managers_count", "employees_count", "status"]

    def get_status(self, obj):
        return "Disabled" if obj.disabled else "Enabled"


class DepartmentPermissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = DepartmentPermission
        fields = ["feature", "level"]


class EmployeeSerializer(serializers.ModelSerializer):
    name = serializers.CharField(read_only=True)
    password = serializers.CharField(write_only=True, required=False, validators=[validate_password])
    status = serializers.SerializerMethodField()
    department_names = serializers.SerializerMethodField()
    department_types = serializers.SerializerMethodField()
    language_names = serializers.SerializerMethodField()
    country_name = serializers.CharField(source="country.name", default="", read_only=True)
    city_name = serializers.CharField(source="city.name", default="", read_only=True)
    supervisor_name = serializers.CharField(source="supervisor.name", default="", read_only=True)
    created_by_name = serializers.CharField(source="created_by.name", default="", read_only=True)
    edited_by_name = serializers.CharField(source="edited_by.name", default="", read_only=True)

    class Meta:
        model = User
        fields = [
            "id", "username", "password", "first_name", "middle_name", "last_name", "name", "email", "phone",
            "second_phone", "skype", "country", "country_name", "city", "city_name", "languages", "language_names",
            "title", "role", "departments", "department_names", "department_types", "supervisor", "supervisor_name",
            "status", "is_active", "is_deleted", "date_joined", "created_by_name", "edited_by_name", "edited_at",
            "totp_enabled",
        ]
        read_only_fields = ["is_active", "is_deleted", "date_joined", "edited_at", "totp_enabled"]

    def get_status(self, obj):
        return "Deleted" if obj.is_deleted else "Enabled" if obj.is_active else "Disabled"

    def get_department_names(self, obj):
        return ", ".join(d.name for d in obj.departments.all())

    def get_department_types(self, obj):
        return ", ".join(sorted({d.type for d in obj.departments.all()}))

    def get_language_names(self, obj):
        return ", ".join(x.full_name for x in obj.languages.all())

    def validate(self, attrs):
        if self.instance is None and not attrs.get("password"):
            raise serializers.ValidationError({"password": "This field is required."})
        return attrs

    def create(self, validated):
        password = validated.pop("password")
        departments, languages = validated.pop("departments", []), validated.pop("languages", [])
        user = User(**validated)
        user.set_password(password)
        user.save()
        user.departments.set(departments)
        user.languages.set(languages)
        return user

    def update(self, instance, validated):
        password = validated.pop("password", None)
        instance = super().update(instance, validated)
        if password:
            instance.set_password(password)
            instance.save(update_fields=["password"])
        return instance


class ProfileSerializer(serializers.ModelSerializer):
    """The signed-in employee. Role, departments and username are not self-editable."""

    name = serializers.CharField(read_only=True)
    features = serializers.SerializerMethodField()
    password = serializers.CharField(write_only=True, required=False, validators=[validate_password])
    current_password = serializers.CharField(write_only=True, required=False)

    class Meta:
        model = User
        fields = [
            "id", "username", "first_name", "last_name", "name", "email", "phone", "skype", "title", "role",
            "is_superuser", "totp_enabled", "features", "password", "current_password",
        ]
        read_only_fields = ["username", "role", "is_superuser", "totp_enabled"]

    def get_features(self, obj):
        return feature_levels(obj)

    def validate(self, attrs):
        current = attrs.pop("current_password", "")
        if attrs.get("password") and not self.instance.check_password(current):
            raise serializers.ValidationError({"current_password": "The current password is wrong."})
        return attrs

    def update(self, instance, validated):
        password = validated.pop("password", None)
        instance = super().update(instance, validated)
        if password:
            instance.set_password(password)
            instance.save(update_fields=["password"])
        return instance


class EmployeeCommentSerializer(serializers.ModelSerializer):
    author_name = serializers.CharField(source="author.name", default="", read_only=True)

    class Meta:
        model = EmployeeComment
        fields = ["id", "employee", "author_name", "note", "created_at"]


class EmployeeLogSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.name", default="", read_only=True)

    class Meta:
        model = EmployeeLog
        fields = ["id", "employee", "created_by_name", "note", "created_at"]


class LoginHistorySerializer(serializers.ModelSerializer):
    status = serializers.SerializerMethodField()

    class Meta:
        model = LoginHistory
        fields = ["id", "side", "action", "status", "success", "subject_id", "name", "ip", "time", "details"]

    def get_status(self, obj):
        return "Success" if obj.success else "Failed"
