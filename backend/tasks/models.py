from django.conf import settings
from django.db import models

USER = settings.AUTH_USER_MODEL


class Task(models.Model):
    class Topic(models.TextChoices):
        PAMM_LINK = "PAMM Link Request"
        PAMM_UNLINK = "PAMM Unlink Request"
        APPLICATION = "Application"
        NEW_ACCOUNT = "New Account"
        LEVERAGE = "Leverage"
        DEPOSIT = "Deposit"
        DOCUMENTS = "Documents"
        CREDIT = "Credit"
        PAYMENT = "Payment"
        WITHDRAWAL = "Withdrawal"
        TRANSFER = "Transfer"
        CHANGE_INFO = "Change Info"

    class Type(models.TextChoices):
        INTERNAL_PUBLIC = "Internal Public"
        INTERNAL_PRIVATE = "Internal Private"
        EXTERNAL_PUBLIC = "External Public"
        EXTERNAL_PRIVATE = "External Private"

    class Status(models.TextChoices):
        REMOVED = "Removed"
        APPROVED = "Approved - Closed"
        NOT_APPROVED = "Not Approved - Closed"
        REASSIGNED = "Reassigned - Pending"
        IN_PROGRESS = "In Progress - Pending"
        BLOCKED = "Blocked by another task - Pending"

    class Priority(models.TextChoices):
        URGENT = "Urgent"
        HIGH = "High"
        NORMAL = "Normal"
        NA = "N/A"

    OPEN = ["Reassigned - Pending", "In Progress - Pending", "Blocked by another task - Pending"]

    topic = models.CharField(max_length=30, choices=Topic.choices, db_index=True)
    type = models.CharField(max_length=20, choices=Type.choices, default=Type.INTERNAL_PUBLIC)
    status = models.CharField(max_length=40, choices=Status.choices, default=Status.IN_PROGRESS, db_index=True)
    priority = models.CharField(max_length=10, choices=Priority.choices, default=Priority.NORMAL)
    title = models.CharField(max_length=200, blank=True)
    note = models.TextField(blank=True)
    client = models.ForeignKey("clients.Client", on_delete=models.CASCADE, related_name="tasks")
    account = models.ForeignKey("trading.TradingAccount", null=True, blank=True, on_delete=models.SET_NULL, related_name="tasks")
    platform = models.ForeignKey("trading.Platform", null=True, blank=True, on_delete=models.SET_NULL, related_name="tasks")
    initiated_on = models.CharField(max_length=80, default="CRM")
    # Topic-specific request: {"account_type": 3}, {"leverage": 200}, {"investor_account": 5}, {"field": "email", ...}
    payload = models.JSONField(default=dict, blank=True)
    assigned_to = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="tasks")
    created_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    processed_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    processed_at = models.DateTimeField(null=True, blank=True)
    reason = models.TextField(blank=True)
    silent = models.BooleanField(default=False)
    confirmation_image = models.ImageField(upload_to="tasks/", blank=True)

    class Meta:
        ordering = ["-id"]

    @property
    def is_open(self):
        return self.status in self.OPEN

    def __str__(self):
        return f"#{self.pk} {self.topic}"


class TaskReassignment(models.Model):
    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="reassignments")
    from_user = models.ForeignKey(USER, null=True, on_delete=models.SET_NULL, related_name="+")
    to_user = models.ForeignKey(USER, null=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
