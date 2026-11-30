from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    ordering = ["-date_joined"]
    list_display = ["name", "email", "phone", "role", "is_demo", "is_active", "last_login"]
    list_filter = ["role", "is_demo", "is_active", "stage"]
    search_fields = ["phone", "name", "email"]
    fieldsets = (
        (None, {"fields": ("phone", "email", "password")}),
        ("Profile", {"fields": ("name", "stage", "interests", "daily_min", "reminder", "language", "xp", "streak", "last_active", "is_demo")}),
        ("Access", {"fields": ("role", "is_active", "must_change_password", "created_by"), "description": "Role sets CMS access. Super admin = Django admin too. Empty role = learner."}),
    )
    add_fieldsets = ((None, {"fields": ("phone", "email", "name", "role", "password1", "password2"), "description": "For staff use any unique phone id, e.g. staff-ravi."}),)
    readonly_fields = ["created_by"]
