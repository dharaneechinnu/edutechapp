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
