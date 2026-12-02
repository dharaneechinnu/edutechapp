"""Course certificates: designs the team uploads, a rule per course (auto or manual release), and issued certificates."""

import secrets

from django.conf import settings
from django.core.validators import URLValidator
from django.db import models

# Fields a design can show. Positions are % of the image, so any image size works.
FIELDS = {
    "name": "Learner name",
    "course": "Course title",
    "date": "Date issued",
    "code": "Certificate ID",
    "hours": "Course length",
    "verify": "Verify link",
}


def default_layout():
    return [
        {"key": "name", "x": 50, "y": 46, "size": 5.2, "color": "#101828", "align": "center", "font": "serif", "bold": True},
        {"key": "course", "x": 50, "y": 60, "size": 2.6, "color": "#344054", "align": "center", "font": "sans", "bold": True},
        {"key": "date", "x": 22, "y": 84, "size": 1.6, "color": "#475467", "align": "center", "font": "sans", "bold": False},
        {"key": "code", "x": 78, "y": 84, "size": 1.6, "color": "#475467", "align": "center", "font": "sans", "bold": False},
    ]


class CertificateDesign(models.Model):
    """A certificate background (PNG/JPG, usually landscape A4 like 3508×2480) with where each field goes."""

    name = models.CharField(max_length=80)
    background = models.ImageField(upload_to="certificates/designs/")
    width = models.PositiveIntegerField(default=0, editable=False)
    height = models.PositiveIntegerField(default=0, editable=False)
    layout = models.JSONField(default=default_layout, help_text="[{key, x, y, size, color, align, font, bold}] in % of the image")
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class CourseCertificate(models.Model):
    """Whether a course gives a certificate, which design, and how it's released."""

    MODES = [("auto", "Auto release: issued as soon as the course is finished"), ("manual", "Manual release: the team reviews, then releases")]

    course = models.OneToOneField("content.Course", related_name="certificate_rule", on_delete=models.CASCADE)
    design = models.ForeignKey(CertificateDesign, related_name="courses", on_delete=models.PROTECT)
    mode = models.CharField(max_length=10, choices=MODES, default="auto")
    requires_project = models.BooleanField(default=False, help_text="Manual only: the learner submits a project link for review")
    project_brief = models.TextField(max_length=1000, blank=True, help_text="What to build and submit, shown in the app")
    is_active = models.BooleanField(default=True)
    updated = models.DateTimeField(auto_now=True)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    def __str__(self):
        return f"{self.course} ({self.mode})"


def new_code() -> str:
    """Short, readable, hard to guess: CM-7K3D-9QX2 (no 0/O/1/I)."""
    abc = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
    raw = "".join(secrets.choice(abc) for _ in range(8))
    return f"CM-{raw[:4]}-{raw[4:]}"


class Certificate(models.Model):
    STATUS = [
        ("awaiting_project", "Waiting for the learner's project"),
        ("pending", "Waiting for review"),
        ("issued", "Issued"),
        ("rejected", "Sent back"),
        ("revoked", "Revoked"),
    ]

    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="certificates", on_delete=models.CASCADE)
    course = models.ForeignKey("content.Course", related_name="certificates", on_delete=models.PROTECT)
    status = models.CharField(max_length=20, choices=STATUS)
    code = models.CharField(max_length=14, unique=True, default=new_code, editable=False)

    # What's printed, frozen at release so the certificate never changes afterwards.
    learner_name = models.CharField(max_length=80, blank=True)
    course_title = models.CharField(max_length=120, blank=True)
    design = models.ForeignKey(CertificateDesign, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    image = models.ImageField(upload_to="certificates/issued/", blank=True)
    pdf = models.FileField(upload_to="certificates/issued/", blank=True)

    project_url = models.URLField(max_length=300, blank=True, validators=[URLValidator(schemes=["https", "http"])])
    project_note = models.TextField(max_length=1000, blank=True)
    review_note = models.TextField(max_length=1000, blank=True, help_text="Shown to the learner when sent back or revoked")

    completed_at = models.DateTimeField(auto_now_add=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    issued_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    updated = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated"]
        constraints = [models.UniqueConstraint(fields=["user", "course"], name="one_certificate_per_course")]

    def __str__(self):
        return f"{self.code} {self.course_title or self.course_id}"
