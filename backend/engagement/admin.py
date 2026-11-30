from django.contrib import admin

from .models import Attempt, Comment


@admin.register(Comment)
class CommentAdmin(admin.ModelAdmin):
    list_display = ["text", "user", "reel", "is_hidden", "created"]
    list_filter = ["is_hidden"]
    list_editable = ["is_hidden"]


@admin.register(Attempt)
class AttemptAdmin(admin.ModelAdmin):
    list_display = ["user", "exercise", "score", "total", "xp_earned", "created"]
