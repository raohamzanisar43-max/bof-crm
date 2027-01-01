from django.contrib import admin

from . import models

for model in (
    models.Country, models.City, models.Region, models.Language, models.Currency, models.Setting, models.CompanyImage,
    models.DocumentType, models.KYCRule, models.EmailType, models.EmailDefault, models.BlacklistedIP, models.Whitelabel,
    models.ChatSetting, models.Lookup,
):
    admin.site.register(model)
