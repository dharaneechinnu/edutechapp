import hashlib
import re

from django.conf import settings
from django.core.validators import RegexValidator
from django.db import models


def version_tuple(v: str) -> tuple[int, ...]:
    return tuple(int(x) for x in re.findall(r"\d+", v or "")[:3]) or (0,)


class FeatureFlag(models.Model):
    """Turn a feature on or off without shipping a new app. Rules are checked top to bottom."""

    AUDIENCES = [("everyone", "Everyone"), ("learners", "Learners only"), ("staff", "Staff only")]
    PLATFORMS = ["android", "ios", "web"]

    key = models.SlugField(max_length=50, unique=True, validators=[RegexValidator(r"^[a-z][a-z0-9_]*$", "Use lower_snake_case.")], help_text="Used in code, e.g. reel_comments")
    name = models.CharField(max_length=80)
    description = models.CharField(max_length=200, blank=True)
    enabled = models.BooleanField(default=False, help_text="Master switch. Off = off for everyone")
    audience = models.CharField(max_length=10, choices=AUDIENCES, default="everyone")
    rollout = models.PositiveSmallIntegerField(default=100, help_text="% of people who get it (0–100)")
    platforms = models.JSONField(default=list, blank=True, help_text='Empty = all. e.g. ["android", "ios"]')
    min_app_version = models.CharField(max_length=20, blank=True, help_text="e.g. 1.2.0. Empty = any")
    testers = models.JSONField(default=list, blank=True, help_text="Phone numbers that always get it (when switched on)")
    updated = models.DateTimeField(auto_now=True)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["key"]

    def __str__(self):
        return self.key

    def bucket(self, who: str) -> int:
        """Stable 0–99 number per flag + person, so a learner never flips between on and off."""
        return int(hashlib.sha256(f"{self.key}:{who}".encode()).hexdigest()[:8], 16) % 100

    def is_on_for(self, user=None, platform: str = "", app_version: str = "", device: str = "") -> bool:
        if not self.enabled:
            return False
        authed = bool(user and user.is_authenticated)
        if authed and user.phone in (self.testers or []):
            return True
        if self.audience == "staff" and not (authed and user.is_staff):
            return False
        if self.audience == "learners" and authed and user.is_staff:
            return False
        if self.platforms and platform and platform.lower() not in self.platforms:
            return False
        if self.min_app_version and app_version and version_tuple(app_version) < version_tuple(self.min_app_version):
            return False
        if self.rollout >= 100:
            return True
        if self.rollout <= 0:
            return False
        who = f"u{user.id}" if authed else (device or "anon")
        return self.bucket(who) < self.rollout
