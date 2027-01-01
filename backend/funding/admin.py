from django.contrib import admin

from . import models


@admin.register(models.Transaction)
class TransactionAdmin(admin.ModelAdmin):
    list_display = ["id", "type", "client", "amount_requested", "currency", "status", "created_at"]
    list_filter = ["status", "type"]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


for model in (models.TransactionType, models.ClientPaymentMethod, models.Invoice, models.InvoicePayment):
    admin.site.register(model)
