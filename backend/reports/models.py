from django.conf import settings
from django.db import models

USER = settings.AUTH_USER_MODEL


class CustomReport(models.Model):
    name = models.CharField(max_length=120)
    owner = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="reports")
    # [{"id": "w1", "type": "table|chart|pie|card|filter", "source": "clients", "title": "", "size": 100, ...}]
    widgets = models.JSONField(default=list, blank=True)
    favorites = models.ManyToManyField(USER, blank=True, related_name="favorite_reports")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]


class ReportAccess(models.Model):
    class Level(models.TextChoices):
        READ = "Read"
        WRITE = "Write"

    report = models.ForeignKey(CustomReport, on_delete=models.CASCADE, related_name="access")
    employee = models.ForeignKey(USER, null=True, blank=True, on_delete=models.CASCADE)
    department = models.ForeignKey("accounts.Department", null=True, blank=True, on_delete=models.CASCADE)
    level = models.CharField(max_length=5, choices=Level.choices, default=Level.READ)


class TableConfig(models.Model):
    """Config button of every table: which columns are shown, their order and their labels."""

    user = models.ForeignKey(USER, on_delete=models.CASCADE)
    table = models.CharField(max_length=80)
    columns = models.JSONField(default=list)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "table"], name="uniq_user_table")]


class Notification(models.Model):
    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="notifications")
    kind = models.CharField(max_length=20)  # task | reminder
    text = models.CharField(max_length=255)
    task = models.ForeignKey("tasks.Task", null=True, blank=True, on_delete=models.CASCADE)
    reminder = models.ForeignKey("clients.Reminder", null=True, blank=True, on_delete=models.CASCADE)
    read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]
