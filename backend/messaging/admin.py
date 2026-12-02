from django.contrib import admin

from .models import Message, MessageEvent


@admin.register(Message)
class MessageAdmin(admin.ModelAdmin):
    list_display = ["name", "style", "trigger", "audience", "frequency", "is_active", "status", "starts_at", "ends_at"]
    list_editable = ["is_active"]
    list_filter = ["is_active", "style", "trigger", "audience"]
    search_fields = ["name", "title"]
    readonly_fields = ["created", "updated", "updated_by"]
    fieldsets = (
        (None, {"fields": ("name", "is_active", "style", "trigger", "trigger_value")}),
        ("Text (English)", {"fields": ("title", "body", "button_label", "button_link", "dismiss_label", "translations")}),
        ("Look", {"fields": ("icon", "image", "color")}),
        ("Who and when", {"fields": ("audience", "platforms", "min_app_version", "testers", "frequency", "priority", "starts_at", "ends_at")}),
        ("History", {"fields": ("created", "updated", "updated_by")}),
    )

    def save_model(self, request, obj, form, change):
        obj.updated_by = request.user
        super().save_model(request, obj, form, change)


@admin.register(MessageEvent)
class MessageEventAdmin(admin.ModelAdmin):
    list_display = ["message", "kind", "user", "device", "created"]
    list_filter = ["kind", "message"]
    readonly_fields = ["message", "kind", "user", "device", "created"]

    def has_add_permission(self, request):
        return False
