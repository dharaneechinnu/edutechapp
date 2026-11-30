from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    ordering = ["-date_joined"]
    list_display = ["phone", "name", "email", "stage", "xp", "streak", "is_demo", "is_staff", "is_active"]
    list_filter = ["is_demo", "is_staff", "is_active", "stage"]
    search_fields = ["phone", "name", "email"]
    fieldsets = (
        (None, {"fields": ("phone", "email", "password")}),
        ("Profile", {"fields": ("name", "stage", "interests", "daily_min", "reminder", "language", "xp", "streak", "last_active", "is_demo")}),
        ("Access", {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
    )
    add_fieldsets = ((None, {"fields": ("phone", "email", "password1", "password2")}),)
