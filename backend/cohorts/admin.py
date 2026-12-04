from django.contrib import admin

from .models import Cohort, CohortMember, CohortPost, CohortSession


class SessionInline(admin.TabularInline):
    model = CohortSession
    extra = 0


@admin.register(Cohort)
class CohortAdmin(admin.ModelAdmin):
    list_display = ["name", "course", "starts_on", "ends_on", "join_mode", "join_code", "is_active"]
    list_filter = ["is_active", "course"]
    inlines = [SessionInline]


admin.site.register(CohortMember)
admin.site.register(CohortPost)
