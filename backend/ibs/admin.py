from django.contrib import admin

from . import models

for model in (models.Campaign, models.RebateRule, models.IBLink, models.SalesLink, models.RebateIssue):
    admin.site.register(model)
