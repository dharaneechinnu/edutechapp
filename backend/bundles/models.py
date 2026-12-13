"""An interactive activity's web files (HTML, CSS, JS, images…), uploaded from the CMS and played in the app's WebView."""

import secrets

from django.conf import settings
from django.db import models


def new_key() -> str:
    return secrets.token_urlsafe(12)


class ActivityBundle(models.Model):
    SOURCES = [("upload", "Uploaded files"), ("code", "Written in the CMS")]

    exercise = models.OneToOneField("content.ExerciseSet", related_name="bundle", on_delete=models.CASCADE)
    # A new key for every upload: the URL changes, so phones never mix old and new files.
    key = models.CharField(max_length=32, unique=True, default=new_key, editable=False)
    version = models.PositiveIntegerField(default=1)
    source = models.CharField(max_length=10, choices=SOURCES, default="upload")
    files = models.JSONField(default=list, help_text="[{path, size}] in the bundle")
    size = models.PositiveIntegerField(default=0, help_text="Bytes, all files")
    code = models.JSONField(default=dict, blank=True, help_text="html / css / js when written in the CMS, so it can be edited again")
    updated = models.DateTimeField(auto_now=True)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    def __str__(self):
        return f"{self.exercise.slug} v{self.version}"

    def storage_path(self, path: str) -> str:
        return f"bundles/{self.key}/{path}"


class CustomBundle(models.Model):
    """
    A reusable activity template from the CMS bundle catalog (same idea as Poornatha's CustomBundle).
    It is a folder of web files with a manifest.json. Many custom activities can use one bundle,
    each with its own text and payload, which the app hands to the page in the `lms:init` event.
    """

    name = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    manifest_id = models.SlugField(max_length=80, unique=True, help_text="The manifest's id, kebab-case")
    version = models.CharField(max_length=20, help_text="Semver from the manifest; must go up on every upload")
    manifest = models.JSONField(default=dict)
    # A new key for every upload, like ActivityBundle: the URL changes, so phones never mix versions.
    key = models.CharField(max_length=32, unique=True, default=new_key, editable=False)
    files = models.JSONField(default=list, help_text="[{path, size}] in the bundle")
    size = models.PositiveIntegerField(default=0)
    text = models.JSONField(default=dict, blank=True, help_text="Shared UI text: {language: {key: value}}")
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-updated", "-id"]

    def __str__(self):
        return f"{self.name} v{self.version}"

    @property
    def entry(self) -> str:
        return (self.manifest or {}).get("entry") or "index.html"

    def storage_path(self, path: str) -> str:
        return f"bundles/{self.key}/{path}"


class CustomActivity(models.Model):
    """A custom activity's own content: which bundle it runs, plus its text and payload."""

    exercise = models.OneToOneField("content.ExerciseSet", related_name="custom", on_delete=models.CASCADE)
    bundle = models.ForeignKey(CustomBundle, related_name="activities", on_delete=models.PROTECT)
    text = models.JSONField(default=dict, blank=True, help_text="Activity text: {language: {key: value}}. Wins over the bundle's text")
    payload = models.JSONField(default=dict, blank=True, help_text="Structural data, the same in every language")

    def __str__(self):
        return f"{self.exercise.slug} → {self.bundle.manifest_id}"
