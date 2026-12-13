"""Cohorts: a batch of learners who take one course together, with live sessions, updates and a leaderboard."""

import secrets
import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone

CODE_ABC = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"  # no 0/O/1/I


def new_join_code() -> str:
    return "".join(secrets.choice(CODE_ABC) for _ in range(6))


class Cohort(models.Model):
    uid = models.UUIDField(default=uuid.uuid4, unique=True, editable=False, help_text="Permanent reference. Never changes")
    JOIN = [("code", "Anyone with the join code"), ("closed", "Only people the team adds")]

    name = models.CharField(max_length=80, help_text="e.g. C++ & DSA · January batch")
    course = models.ForeignKey("content.Course", related_name="cohorts", on_delete=models.PROTECT)
    description = models.TextField(max_length=1000, blank=True)
    starts_on = models.DateField()
    ends_on = models.DateField()
    capacity = models.PositiveIntegerField(default=0, help_text="0 = no limit")
    join_mode = models.CharField(max_length=10, choices=JOIN, default="code")
    join_code = models.CharField(max_length=6, unique=True, default=new_join_code)
    mentor_name = models.CharField(max_length=80, blank=True, help_text="The person who runs it, if any")
    community_url = models.URLField(blank=True, help_text="WhatsApp, Discord or Telegram group (https://)")
    is_active = models.BooleanField(default=True, help_text="Off = hidden from learners")
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-starts_on", "name"]

    def __str__(self):
        return self.name

    def clean(self):
        if self.starts_on and self.ends_on and self.ends_on < self.starts_on:
            raise ValidationError({"ends_on": "The end can't be before the start."})
        if self.community_url and not self.community_url.startswith("https://"):
            raise ValidationError({"community_url": "Use an https:// link."})

    @property
    def phase(self) -> str:
        today = timezone.localdate()
        if today < self.starts_on:
            return "upcoming"
        if today > self.ends_on:
            return "finished"
        return "running"

    @property
    def week(self) -> int | None:
        """Week number of a running cohort (1-based)."""
        if self.phase != "running":
            return None
        return (timezone.localdate() - self.starts_on).days // 7 + 1


class CohortMember(models.Model):
    cohort = models.ForeignKey(Cohort, related_name="members", on_delete=models.CASCADE)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="cohort_memberships", on_delete=models.CASCADE)
    joined_at = models.DateTimeField(auto_now_add=True)
    added_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["joined_at"]
        constraints = [models.UniqueConstraint(fields=["cohort", "user"], name="one_membership_per_cohort")]


class CohortSession(models.Model):
    """A live class, office hours or demo day."""

    cohort = models.ForeignKey(Cohort, related_name="sessions", on_delete=models.CASCADE)
    title = models.CharField(max_length=100)
    description = models.CharField(max_length=300, blank=True)
    starts_at = models.DateTimeField()
    duration_minutes = models.PositiveSmallIntegerField(default=60)
    meeting_url = models.URLField(blank=True, help_text="Google Meet, Zoom… (https://)")
    recording_url = models.URLField(blank=True, help_text="Add after the session")

    class Meta:
        ordering = ["starts_at"]

    def clean(self):
        for f in ("meeting_url", "recording_url"):
            v = getattr(self, f)
            if v and not v.startswith("https://"):
                raise ValidationError({f: "Use an https:// link."})


class CohortPost(models.Model):
    """An update from the team to everyone in the cohort."""

    cohort = models.ForeignKey(Cohort, related_name="posts", on_delete=models.CASCADE)
    text = models.TextField(max_length=2000)
    pinned = models.BooleanField(default=False)
    created = models.DateTimeField(auto_now_add=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-pinned", "-created"]
