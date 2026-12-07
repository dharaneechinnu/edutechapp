from django.contrib import admin

from .models import MentorSettings


@admin.register(MentorSettings)
class MentorSettingsAdmin(admin.ModelAdmin):
    list_display = ["name", "is_enabled", "daily_limit", "updated"]

    def has_add_permission(self, request):
        return not MentorSettings.objects.exists()
