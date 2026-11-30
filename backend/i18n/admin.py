from django.contrib import admin

from .lang import forget_codes
from .models import Language


@admin.register(Language)
class LanguageAdmin(admin.ModelAdmin):
    list_display = ["name", "native_name", "code", "is_active", "order"]
    list_editable = ["is_active", "order"]

    def save_model(self, request, obj, form, change):
        super().save_model(request, obj, form, change)
        forget_codes()

    def has_delete_permission(self, request, obj=None):
        return not (obj and obj.is_default)
