from django.contrib.auth.models import AbstractUser
from django.db import models


class Feature(models.Model):
    """One permission row of the department permission screen (ids are the same as in the old CRM)."""

    READ_ONLY_ACTION, READ_WRITE = 0, 2

    name = models.CharField(max_length=150)
    group = models.CharField(max_length=40, default="Core")
    parent_id_ref = models.PositiveIntegerField(default=0)
    action_id = models.PositiveSmallIntegerField(default=READ_WRITE)
    description = models.TextField(blank=True)

    class Meta:
        ordering = ["group", "name"]

    def __str__(self):
        return self.name


class Department(models.Model):
    class Type(models.TextChoices):
        SALES = "Sales"
        OPERATION = "Operation"
        CUSTOM = "Custom"

    class Access(models.IntegerChoices):
        ASSIGNED = 1, "Assigned"
        FILTERS = 2, "Filters"
        ALL = 3, "All"

    name = models.CharField(max_length=120, unique=True)
    type = models.CharField(max_length=20, choices=Type.choices, default=Type.CUSTOM)
    disabled = models.BooleanField(default=False)
    deleted = models.BooleanField(default=False)
    access_type = models.PositiveSmallIntegerField(choices=Access.choices, default=Access.ASSIGNED)
    # regions, countries, cities, languages, client_types, client_statuses, platforms, traders,
    # departments, client_states, lead_statuses, trader_statuses, whitelabel_statuses, ib_statuses
    filters = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class DepartmentPermission(models.Model):
    class Level(models.IntegerChoices):
        NONE = 0, "None"
        READ = 1, "Read"
        WRITE = 2, "Write"

    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name="permissions")
    feature = models.ForeignKey(Feature, on_delete=models.CASCADE)
    level = models.PositiveSmallIntegerField(choices=Level.choices, default=Level.NONE)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["department", "feature"], name="uniq_department_feature")]


class User(AbstractUser):
    """CRM employee."""

    class Role(models.TextChoices):
        EMPLOYEE = "Employee"
        MANAGER = "Manager"

    middle_name = models.CharField(max_length=100, blank=True)
    phone = models.CharField(max_length=40, blank=True)
    second_phone = models.CharField(max_length=40, blank=True)
    skype = models.CharField(max_length=100, blank=True)
    country = models.ForeignKey("company.Country", null=True, blank=True, on_delete=models.SET_NULL)
    city = models.ForeignKey("company.City", null=True, blank=True, on_delete=models.SET_NULL)
    languages = models.ManyToManyField("company.Language", blank=True)
    title = models.CharField(max_length=120, blank=True)
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.EMPLOYEE)
    departments = models.ManyToManyField(Department, blank=True, related_name="employees")
    supervisor = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="team")
    is_deleted = models.BooleanField(default=False)
    created_by = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    edited_by = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    edited_at = models.DateTimeField(auto_now=True)
    totp_secret = models.CharField(max_length=64, blank=True)
    totp_pending = models.CharField(max_length=64, blank=True)
    totp_enabled = models.BooleanField(default=False)

    class Meta:
        ordering = ["first_name", "last_name"]

    @property
    def name(self):
        return " ".join(p for p in (self.first_name, self.middle_name, self.last_name) if p) or self.username

    def __str__(self):
        return self.name


class EmployeeComment(models.Model):
    employee = models.ForeignKey(User, on_delete=models.CASCADE, related_name="notes")
    author = models.ForeignKey(User, null=True, on_delete=models.SET_NULL, related_name="+")
    note = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class EmployeeLog(models.Model):
    employee = models.ForeignKey(User, on_delete=models.CASCADE, related_name="logs")
    created_by = models.ForeignKey(User, null=True, on_delete=models.SET_NULL, related_name="+")
    note = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class LoginHistory(models.Model):
    class Side(models.TextChoices):
        CLIENT = "client"
        EMPLOYEE = "employee"

    side = models.CharField(max_length=10, choices=Side.choices, default=Side.EMPLOYEE)
    subject_id = models.PositiveBigIntegerField(null=True, blank=True)
    name = models.CharField(max_length=200)
    action = models.CharField(max_length=40, default="Login")
    success = models.BooleanField(default=False)
    ip = models.GenericIPAddressField(null=True, blank=True)
    details = models.CharField(max_length=255, blank=True)
    time = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-time"]
