from django.contrib import admin

from .models import ContentLink


@admin.register(ContentLink)
class ContentLinkAdmin(admin.ModelAdmin):
    list_display = ["source_kind", "source_uid", "relation", "target_kind", "target_uid", "order", "origin"]
    list_filter = ["relation", "source_kind", "target_kind", "origin"]
