from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models


class Language(models.Model):
    """A language the content can be written in. English is the default and the fallback for all others."""

    code = models.SlugField(max_length=10, unique=True, help_text="Short code, e.g. en, ta, hi")
    name = models.CharField(max_length=40, help_text="Name in English, e.g. Tamil")
    native_name = models.CharField(max_length=40, help_text="Name in the language itself, e.g. தமிழ்")
    is_active = models.BooleanField(default=True, help_text="Learners can pick it in the app")
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]

    def __str__(self):
        return f"{self.name} ({self.code})"

    @property
    def is_default(self):
        return self.code == settings.DEFAULT_CONTENT_LANGUAGE

    def clean(self):
        if self.is_default and not self.is_active:
            raise ValidationError("English is required and can't be turned off.")

    def delete(self, *args, **kwargs):
        if self.is_default:
            raise ValidationError("English can't be deleted.")
        return super().delete(*args, **kwargs)
