from django.conf import settings
from django.contrib import admin, messages

from .models import AuthEvent, DemoAccount, SmsSettings
from .sms import PROVIDERS


@admin.register(DemoAccount)
class DemoAccountAdmin(admin.ModelAdmin):
    """Test logins. They sign in on the normal login screen; no SMS is ever sent for them."""

    list_display = ["phone", "name", "email", "otp_mode", "is_active", "last_login", "note"]
    list_filter = ["otp_mode", "is_active"]
    list_editable = ["is_active"]
    search_fields = ["phone", "name", "email"]
    readonly_fields = ["last_login", "created"]
    fieldsets = (
        ("Who", {"fields": ("name", "email", "phone", "note")}),
        ("Login code", {"fields": ("otp_mode", "fixed_code"), "description": f"Fixed: only this {settings.OTP_LENGTH}-digit code works. Any: every {settings.OTP_LENGTH}-digit code works."}),
        ("Status", {"fields": ("is_active", "last_login", "created")}),
    )


@admin.register(SmsSettings)
class SmsSettingsAdmin(admin.ModelAdmin):
    """Pick the SMS provider for real users. Keys stay in server settings, never here."""

    list_display = ["provider", "updated", "updated_by"]
    readonly_fields = ["updated", "updated_by", "provider_keys"]
    fields = ["provider", "provider_keys", "updated", "updated_by"]

    @admin.display(description="Keys found in server settings")
    def provider_keys(self, obj):
        return ", ".join(f"{p.label}: {'yes' if p.configured() else 'missing'}" for p in PROVIDERS.values())

    def has_add_permission(self, request):
        return not SmsSettings.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False

    def save_model(self, request, obj, form, change):
        obj.updated_by = request.user
        super().save_model(request, obj, form, change)
        messages.info(request, f"Real users now get codes from {obj.get_provider_display()}.")


@admin.register(AuthEvent)
class AuthEventAdmin(admin.ModelAdmin):
    """Read-only login audit log."""

    list_display = ["created", "kind", "who", "ip", "detail"]
    list_filter = ["kind"]
    search_fields = ["who", "ip", "detail"]
    date_hierarchy = "created"

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
