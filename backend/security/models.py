import hashlib
import hmac
import secrets
from datetime import timedelta

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import RegexValidator
from django.db import models
from django.utils import timezone

PHONE = RegexValidator(r"^[6-9]\d{9}$", "Enter a valid 10-digit Indian mobile number.")


def mask(phone: str) -> str:
    return f"******{phone[-4:]}" if phone else ""


def _digest(phone: str, code: str) -> str:
    return hmac.new(settings.SECRET_KEY.encode(), f"{phone}:{code}".encode(), hashlib.sha256).hexdigest()


class OtpCode(models.Model):
    """One login code. Stored hashed, expires, single use, limited tries."""

    phone = models.CharField(max_length=10, db_index=True)
    code_hash = models.CharField(max_length=64, blank=True)
    provider = models.CharField(max_length=20, default="console")
    provider_ref = models.CharField(max_length=120, blank=True, help_text="Provider's id when it checks codes itself")
    is_demo = models.BooleanField(default=False)
    attempts = models.PositiveSmallIntegerField(default=0)
    used = models.BooleanField(default=False)
    created = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created"]

    @staticmethod
    def new_code() -> str:
        return "".join(str(secrets.randbelow(10)) for _ in range(settings.OTP_LENGTH))

    def set_code(self, code: str):
        self.code_hash = _digest(self.phone, code)

    def matches(self, code: str) -> bool:
        return bool(self.code_hash) and hmac.compare_digest(self.code_hash, _digest(self.phone, code))

    @property
    def expired(self) -> bool:
        return timezone.now() - self.created > timedelta(seconds=settings.OTP_TTL_SECONDS)


class SmsSettings(models.Model):
    """Which SMS provider sends login codes. One row; staff switch it in the CMS or admin."""

    CHOICES = [("console", "Console (development)"), ("msg91", "MSG91"), ("messagecentral", "Message Central")]

    provider = models.CharField(max_length=20, choices=CHOICES, default="console")
    updated = models.DateTimeField(auto_now=True)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        verbose_name = verbose_name_plural = "SMS settings"

    def __str__(self):
        return f"SMS provider: {self.get_provider_display()}"

    def clean(self):
        from .sms import PROVIDERS

        if self.provider == "console" and not settings.SMS_ALLOW_CONSOLE:
            raise ValidationError({"provider": "Console only prints codes. Pick a real provider in production."})
        if not PROVIDERS[self.provider].configured():
            raise ValidationError({"provider": f"{PROVIDERS[self.provider].label} keys are missing in the server settings."})

    def save(self, *args, **kwargs):
        self.pk = 1  # always one row
        super().save(*args, **kwargs)

    @classmethod
    def current(cls) -> "SmsSettings":
        obj = cls.objects.filter(pk=1).first()
        return obj or cls(pk=1, provider=settings.SMS_PROVIDER)


class DemoAccount(models.Model):
    """A test login (store review, demos, QA). Same phone rules as real users, but no SMS is sent."""

    MODES = [("fixed", "Fixed code"), ("any", "Any code")]

    phone = models.CharField(max_length=10, unique=True, validators=[PHONE])
    name = models.CharField(max_length=40)
    email = models.EmailField(blank=True)
    otp_mode = models.CharField(max_length=5, choices=MODES, default="fixed")
    fixed_code = models.CharField(max_length=8, blank=True, validators=[RegexValidator(r"^\d+$", "Digits only.")])
    is_active = models.BooleanField(default=True)
    note = models.CharField(max_length=120, blank=True, help_text="Who uses it, e.g. Play Store review")
    last_login = models.DateTimeField(null=True, blank=True)
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["phone"]

    def __str__(self):
        return f"{self.name} ({self.phone})"

    def clean(self):
        from accounts.models import User

        # Never put a demo login on a real learner's number: anyone with the demo code would get in.
        if User.objects.filter(phone=self.phone, is_demo=False).exclude(is_staff=True, phone="0000000000").exists():
            raise ValidationError({"phone": "This number belongs to a real learner. Use another number."})
        if self.otp_mode == "fixed" and len(self.fixed_code or "") != settings.OTP_LENGTH:
            raise ValidationError({"fixed_code": f"Enter a {settings.OTP_LENGTH}-digit code."})

    def accepts(self, code: str) -> bool:
        if len(code) != settings.OTP_LENGTH or not code.isdigit():
            return False
        return self.otp_mode == "any" or hmac.compare_digest(code, self.fixed_code)


class AuthEvent(models.Model):
    """Login audit log: who tried what, from where, and whether it worked."""

    KINDS = [
        ("otp_sent", "Code sent"),
        ("otp_send_failed", "Code send failed"),
        ("otp_ok", "Code accepted"),
        ("otp_bad", "Wrong code"),
        ("demo_login", "Demo login"),
        ("locked", "Locked out"),
        ("staff_ok", "Staff login"),
        ("staff_bad", "Staff wrong password"),
        ("logout", "Logged out"),
        ("logout_all", "Logged out everywhere"),
        ("disabled", "Account turned off"),
        ("staff_created", "Team member added"),
        ("staff_changed", "Team member changed"),
        ("staff_disabled", "Team member turned off"),
        ("password_changed", "Password changed"),
        ("password_reset", "Password reset"),
    ]

    kind = models.CharField(max_length=20, choices=KINDS, db_index=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="auth_events")
    who = models.CharField(max_length=120, blank=True, help_text="Masked phone or staff email")
    ip = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=200, blank=True)
    detail = models.CharField(max_length=200, blank=True)
    created = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created"]

    def __str__(self):
        return f"{self.get_kind_display()} · {self.who}"
