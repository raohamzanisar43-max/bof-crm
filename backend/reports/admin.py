from django.contrib import admin

from .models import CustomReport, Notification, TableConfig

for model in (CustomReport, Notification, TableConfig):
    admin.site.register(model)
