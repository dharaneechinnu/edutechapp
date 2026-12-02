from django.contrib import admin

from .models import ActivityBundle


@admin.register(ActivityBundle)
class ActivityBundleAdmin(admin.ModelAdmin):
    list_display = ["exercise", "version", "source", "size", "updated", "updated_by"]
    readonly_fields = ["exercise", "key", "version", "source", "files", "size", "code", "updated", "updated_by"]

    def has_add_permission(self, request):
        return False  # upload bundles from the CMS
