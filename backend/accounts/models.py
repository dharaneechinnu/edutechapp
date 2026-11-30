import hashlib
import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.utils import timezone


class UserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, phone, password=None, **extra):
        if not phone:
            raise ValueError("Phone is required")
        user = self.model(phone=phone, **extra)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, phone, password=None, **extra):
        extra.setdefault("is_staff", True)
        extra.setdefault("is_superuser", True)
        return self.create_user(phone, password, **extra)


class User(AbstractBaseUser, PermissionsMixin):
    """Learners sign in with phone + OTP. CMS staff also have an email + password."""

    STAGES = [("school", "School student"), ("college", "College student"), ("grad", "Fresher"), ("self", "Self-learner")]

    phone = models.CharField(max_length=15, unique=True)
    email = models.EmailField(unique=True, null=True, blank=True)
    name = models.CharField(max_length=40, blank=True)
    stage = models.CharField(max_length=10, choices=STAGES, blank=True)
    interests = models.JSONField(default=list, blank=True)
    daily_min = models.PositiveSmallIntegerField(default=10)
    reminder = models.CharField(max_length=10, default="evening")
    language = models.CharField(max_length=20, default="English")
    xp = models.PositiveIntegerField(default=0)
    streak = models.PositiveIntegerField(default=0)
    last_active = models.DateField(null=True, blank=True)
    is_staff = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    date_joined = models.DateTimeField(default=timezone.now)

    objects = UserManager()

    USERNAME_FIELD = "phone"
    REQUIRED_FIELDS = ["email"]

    class Meta:
        ordering = ["-date_joined"]

    def __str__(self):
        return self.name or self.phone

    def mark_active(self, xp=0):
        """Add XP and keep the daily streak going."""
        today = timezone.localdate()
        if self.last_active == today:
            pass
        elif self.last_active == today - timedelta(days=1):
            self.streak += 1
        else:
            self.streak = 1
        self.last_active = today
        self.xp += xp
        self.save(update_fields=["xp", "streak", "last_active"])


def _hash(code: str) -> str:
    return hashlib.sha256(f"{settings.SECRET_KEY}:{code}".encode()).hexdigest()


class OtpCode(models.Model):
    phone = models.CharField(max_length=15, db_index=True)
    code_hash = models.CharField(max_length=64)
    created = models.DateTimeField(auto_now_add=True)
    attempts = models.PositiveSmallIntegerField(default=0)
    used = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created"]

    @classmethod
    def issue(cls, phone: str) -> str:
        code = f"{secrets.randbelow(10000):04d}"
        cls.objects.filter(phone=phone, used=False).update(used=True)
        cls.objects.create(phone=phone, code_hash=_hash(code))
        return code

    @property
    def expired(self):
        return timezone.now() - self.created > timedelta(seconds=settings.OTP_TTL_SECONDS)

    def verify(self, code: str) -> bool:
        self.attempts += 1
        ok = secrets.compare_digest(self.code_hash, _hash(code))
        if ok:
            self.used = True
        self.save(update_fields=["attempts", "used"])
        return ok
