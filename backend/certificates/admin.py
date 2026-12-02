from django.contrib import admin

from .models import Certificate, CertificateDesign, CourseCertificate


@admin.register(CertificateDesign)
class DesignAdmin(admin.ModelAdmin):
    list_display = ["name", "width", "height", "updated"]
    readonly_fields = ["width", "height", "updated", "updated_by"]


@admin.register(CourseCertificate)
class RuleAdmin(admin.ModelAdmin):
    list_display = ["course", "design", "mode", "requires_project", "is_active"]
    list_filter = ["mode", "is_active"]


@admin.register(Certificate)
class CertificateAdmin(admin.ModelAdmin):
    list_display = ["code", "learner_name", "course", "status", "issued_at"]
    list_filter = ["status", "course"]
    search_fields = ["code", "learner_name", "user__phone"]
    readonly_fields = ["code", "user", "course", "design", "image", "pdf", "completed_at", "submitted_at", "issued_at", "reviewed_by"]
