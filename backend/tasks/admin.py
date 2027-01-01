from django.contrib import admin

from .models import Task


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    """Read-only status: approvals must go through tasks.services.set_status."""

    list_display = ["id", "topic", "status", "client", "assigned_to", "created_at"]
    list_filter = ["topic", "status"]
    readonly_fields = ["status", "processed_by", "processed_at"]
    raw_id_fields = ["client", "account", "assigned_to", "created_by"]
