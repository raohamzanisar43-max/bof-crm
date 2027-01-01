from django.contrib import admin

from .models import DepositInstruction, PortalSession, TwoFactor


@admin.register(DepositInstruction)
class DepositInstructionAdmin(admin.ModelAdmin):
    list_display = ["method"]


@admin.register(PortalSession)
class PortalSessionAdmin(admin.ModelAdmin):
    list_display = ["id", "client", "employee", "can_write", "ip", "revoked", "created_at", "expires_at"]
    list_filter = ["revoked", "can_write"]
    exclude = ["refresh_hash"]
    readonly_fields = ["client", "employee", "can_write", "ip", "created_at", "expires_at"]

    def has_add_permission(self, request):
        return False


@admin.register(TwoFactor)
class TwoFactorAdmin(admin.ModelAdmin):
    """Delete a row to let a client who lost the phone sign in with the password only. Check who is asking first."""

    list_display = ["client"]
    search_fields = ["client__email", "client__last_name"]
    fields = readonly_fields = ["client"]

    def has_add_permission(self, request):
        return False
