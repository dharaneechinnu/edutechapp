from datetime import timedelta

from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.utils import timezone

from .roles import ROLES, SUPER_ADMIN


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
    language = models.CharField(max_length=10, default="en", help_text="Language code, e.g. en or ta")
    is_demo = models.BooleanField(default=False, help_text="Created by a demo account login")
    # Students choose whether their first name shows on game leaderboards (they always see their own best).
    on_leaderboards = models.BooleanField(default=True, help_text="Show my name on game leaderboards")
    # Staff only. Empty = learner. Super admin is set from Django admin / createsuperuser.
    role = models.CharField(max_length=20, choices=ROLES, blank=True, db_index=True)
    access = models.JSONField(default=dict, blank=True, help_text="Staff only: per-area changes to the role's access, e.g. {\"learners\": \"view\"}")
    must_change_password = models.BooleanField(default=False, help_text="Asked to set a new password at next CMS login")
    created_by = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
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
        return self.name or self.email or self.phone

    def save(self, *args, **kwargs):
        # The role decides access: superuser = Super admin; any role = staff (can sign in to the CMS).
        if self.is_superuser and not self.role:
            self.role = SUPER_ADMIN
        self.is_superuser = self.role == SUPER_ADMIN
        self.is_staff = bool(self.role)
        super().save(*args, **kwargs)

    @property
    def role_label(self):
        return self.get_role_display() if self.role else "Learner"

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
