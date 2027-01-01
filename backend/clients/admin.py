from django.contrib import admin

from . import models


@admin.register(models.Client)
class ClientAdmin(admin.ModelAdmin):
    list_display = ["id", "first_name", "last_name", "email", "state", "client_status", "manager"]
    search_fields = ["first_name", "last_name", "email"]
    list_filter = ["state", "client_status", "deleted"]
    raw_id_fields = ["manager", "ib_parent"]
    exclude = ["portal_password"]


for model in (models.Tag, models.Comment, models.Reminder, models.Communication, models.Document, models.Application, models.ActivityLog, models.LeadList, models.SearchProfile):
    admin.site.register(model)
