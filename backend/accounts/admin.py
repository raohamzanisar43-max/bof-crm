from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import Department, DepartmentPermission, Feature, LoginHistory, User


@admin.register(User)
class EmployeeAdmin(UserAdmin):
    list_display = ["username", "email", "first_name", "last_name", "role", "is_active"]
    fieldsets = UserAdmin.fieldsets + (("CRM", {"fields": ("role", "departments", "supervisor", "title", "phone", "is_deleted")}),)


class PermissionInline(admin.TabularInline):
    model = DepartmentPermission
    extra = 0


@admin.register(Department)
class DepartmentAdmin(admin.ModelAdmin):
    list_display = ["name", "type", "access_type", "disabled"]
    inlines = [PermissionInline]


admin.site.register(Feature)
admin.site.register(LoginHistory)
