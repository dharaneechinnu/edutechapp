"""In-app messages: popups, banners and full-page messages the CMS controls, so no app release is needed."""

import re
import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone

from flags.models import version_tuple

# Where the app may send a learner: one of its pages ("/reels", "/course/cpp") or a web page (https://).
APP_PAGES = {"home", "library", "reels", "settings", "notifications", "streak", "search", "course", "exercise", "note", "player"}
LINK_RE = re.compile(r"^(/[A-Za-z0-9_\-/?=&.%]*|https://\S+)$")


def check_link(value: str):
    if not value:
        return
    if not LINK_RE.match(value):
        raise ValidationError("Use an app page like /reels or /course/cpp, or a web link starting with https://")
    if value.startswith("/") and value.strip("/").split("/")[0].split("?")[0] not in APP_PAGES:
        pages = ", ".join(f"/{p}" for p in sorted(APP_PAGES))
        raise ValidationError(f"The app has no page {value}. Use one of: {pages}")


class Message(models.Model):
    uid = models.UUIDField(default=uuid.uuid4, unique=True, editable=False, help_text="Permanent reference. Never changes")
    STYLES = [("popup", "Popup"), ("banner", "Banner"), ("page", "Full page")]
    TRIGGERS = [
        ("app_open", "When the app opens"),
        ("screen", "When a screen opens"),
        ("lesson_done", "After a lesson is finished"),
        ("course_done", "After a course is finished"),
        ("practice_done", "After a practice is finished"),
        ("streak", "When the streak reaches a number of days"),
    ]
    # Screens the app reports. Keys are the app's route names.
    SCREENS = [("home", "Home"), ("library", "Library"), ("reels", "Reels"), ("practice", "Practise"), ("settings", "Settings"), ("notifications", "Notifications")]
    AUDIENCES = [("everyone", "Everyone"), ("learners", "Signed-in learners"), ("guests", "Not signed in")]
    FREQUENCIES = [("once", "Once per person"), ("daily", "At most once a day"), ("always", "Every time")]
    ICONS = [("none", "None"), ("award", "Trophy"), ("star", "Star"), ("zap", "Flash"), ("gift", "Gift"), ("bell", "Bell"), ("book-open", "Book"), ("heart", "Heart"), ("trending-up", "Growth")]
    COLORS = [("blue", "Blue"), ("green", "Green"), ("orange", "Orange"), ("purple", "Purple")]
    PLATFORMS = ["android", "ios", "web"]

    name = models.CharField(max_length=80, help_text="Only staff see this")
    style = models.CharField(max_length=10, choices=STYLES, default="popup")
    trigger = models.CharField(max_length=20, choices=TRIGGERS, default="app_open")
    trigger_value = models.CharField(
        max_length=40, blank=True,
        help_text="Screen key for 'screen', course ID for 'course_done' (empty = any course), days for 'streak'",
    )

    # English (required). Other languages live in `translations`; empty fields fall back to English.
    title = models.CharField(max_length=80)
    body = models.TextField(max_length=400, blank=True)
    button_label = models.CharField(max_length=30, blank=True, help_text="Empty = no button, just Close")
    button_link = models.CharField(max_length=200, blank=True, validators=[check_link])
    dismiss_label = models.CharField(max_length=30, blank=True, help_text="Second button, e.g. Not now. Empty = Close")
    translations = models.JSONField(default=dict, blank=True, help_text='{"ta": {"title": "...", "body": "...", "button_label": "...", "dismiss_label": "..."}}')

    icon = models.CharField(max_length=12, choices=ICONS, default="none")
    image = models.ImageField(upload_to="messages/", blank=True, null=True)
    color = models.CharField(max_length=10, choices=COLORS, default="blue")

    audience = models.CharField(max_length=10, choices=AUDIENCES, default="everyone")
    platforms = models.JSONField(default=list, blank=True, help_text="Empty = all")
    min_app_version = models.CharField(max_length=20, blank=True)
    testers = models.JSONField(default=list, blank=True, help_text="Phone numbers that see it even while it's off, to check it on a real phone")

    frequency = models.CharField(max_length=10, choices=FREQUENCIES, default="once")
    priority = models.PositiveSmallIntegerField(default=0, help_text="Higher shows first when several match")
    starts_at = models.DateTimeField(null=True, blank=True)
    ends_at = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=False, help_text="Off = only testers see it")

    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-priority", "-updated"]

    def __str__(self):
        return self.name

    def clean(self):
        if self.button_label and not self.button_link:
            raise ValidationError({"button_link": "Add where the button goes."})
        if self.starts_at and self.ends_at and self.ends_at <= self.starts_at:
            raise ValidationError({"ends_at": "End must be after the start."})
        if self.trigger == "screen" and self.trigger_value not in dict(self.SCREENS):
            raise ValidationError({"trigger_value": "Pick a screen."})
        if self.trigger == "streak" and not (self.trigger_value.isdigit() and int(self.trigger_value) > 0):
            raise ValidationError({"trigger_value": "Enter the number of days, e.g. 7."})

    @property
    def status(self) -> str:
        """live, scheduled, ended or off — what staff see in the CMS list."""
        if not self.is_active:
            return "off"
        now = timezone.now()
        if self.starts_at and now < self.starts_at:
            return "scheduled"
        if self.ends_at and now >= self.ends_at:
            return "ended"
        return "live"

    def is_tester(self, user) -> bool:
        return bool(user and user.is_authenticated and user.phone and user.phone in (self.testers or []))

    def matches(self, user=None, platform: str = "", app_version: str = "") -> bool:
        """Who sees it, before the per-person frequency check."""
        if self.is_tester(user):
            return True
        if self.status != "live":
            return False
        authed = bool(user and user.is_authenticated)
        if self.audience == "learners" and not authed:
            return False
        if self.audience == "guests" and authed:
            return False
        if self.platforms and platform and platform.lower() not in self.platforms:
            return False
        if self.min_app_version and app_version and version_tuple(app_version) < version_tuple(self.min_app_version):
            return False
        return True


class MessageEvent(models.Model):
    """One shown / clicked / dismissed, for the CMS stats and the 'once per person' rule."""

    KINDS = [("shown", "Shown"), ("clicked", "Clicked"), ("dismissed", "Dismissed")]

    message = models.ForeignKey(Message, related_name="events", on_delete=models.CASCADE)
    kind = models.CharField(max_length=10, choices=KINDS)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    device = models.CharField(max_length=64, blank=True)
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["message", "kind"]), models.Index(fields=["message", "user"]), models.Index(fields=["message", "device"])]
