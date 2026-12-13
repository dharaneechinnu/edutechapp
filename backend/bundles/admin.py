from django.contrib import admin

from .models import ActivityBundle, CustomActivity, CustomBundle


@admin.register(ActivityBundle)
class ActivityBundleAdmin(admin.ModelAdmin):
    list_display = ["exercise", "version", "source", "size", "updated", "updated_by"]
    readonly_fields = ["exercise", "key", "version", "source", "files", "size", "code", "updated", "updated_by"]

    def has_add_permission(self, request):
        return False  # upload bundles from the CMS


@admin.register(CustomBundle)
class CustomBundleAdmin(admin.ModelAdmin):
    list_display = ["name", "manifest_id", "version", "size", "updated", "updated_by"]
    readonly_fields = ["manifest_id", "version", "manifest", "key", "files", "size", "updated", "updated_by"]

    def has_add_permission(self, request):
        return False  # upload bundles from the CMS


@admin.register(CustomActivity)
class CustomActivityAdmin(admin.ModelAdmin):
    list_display = ["exercise", "bundle"]
    raw_id_fields = ["exercise"]
