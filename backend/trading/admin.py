from django.contrib import admin

from . import models


@admin.register(models.TradingAccount)
class TradingAccountAdmin(admin.ModelAdmin):
    """Balances change only through settled transactions."""

    list_display = ["login", "platform", "client", "currency", "balance", "credit", "enabled"]
    search_fields = ["login"]
    readonly_fields = ["balance", "credit"]
    raw_id_fields = ["client"]


for model in (models.Platform, models.AccountType, models.AccountTypeRule, models.AccountGroup, models.Symbol, models.SymbolMarkup, models.Trade, models.GroupRequest):
    admin.site.register(model)
