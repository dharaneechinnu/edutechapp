from django.contrib import admin

from .models import FeatureFlag


@admin.register(FeatureFlag)
class FeatureFlagAdmin(admin.ModelAdmin):
    list_display = ["key", "name", "enabled", "audience", "rollout", "min_app_version", "updated"]
    list_editable = ["enabled", "rollout"]
    list_filter = ["enabled", "audience"]
    search_fields = ["key", "name"]
    readonly_fields = ["updated", "updated_by"]
    fieldsets = (
        (None, {"fields": ("key", "name", "description", "enabled")}),
        ("Who gets it", {"fields": ("audience", "rollout", "platforms", "min_app_version", "testers")}),
        ("History", {"fields": ("updated", "updated_by")}),
    )

    def save_model(self, request, obj, form, change):
        obj.updated_by = request.user
        super().save_model(request, obj, form, change)
