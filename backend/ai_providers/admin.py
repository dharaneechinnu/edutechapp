from django.contrib import admin

from .models import AIProvider, AIUsage


@admin.register(AIProvider)
class AIProviderAdmin(admin.ModelAdmin):
    list_display = ["name", "kind", "model", "is_enabled", "priority", "key_hint", "last_test_ok"]
    list_editable = ["is_enabled", "priority"]
    readonly_fields = ["key_hint", "last_test_ok", "last_test_at", "last_test_message", "updated_by"]
    exclude = ["api_key_encrypted"]  # set keys in the CMS; they are never shown


@admin.register(AIUsage)
class AIUsageAdmin(admin.ModelAdmin):
    list_display = ["created", "provider_label", "feature", "ok", "error", "input_tokens", "output_tokens", "latency_ms"]
    list_filter = ["ok", "feature"]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
