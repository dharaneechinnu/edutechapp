"""Sign-in for the Django admin with a username instead of a phone number.

The username is the Super admin's name (any letter case). Only active Super admins can sign in
this way, and only when exactly one of them has that name. Phone numbers still work as before
through Django's own ModelBackend.
"""

from django.contrib.auth import get_user_model
from django.contrib.auth.backends import ModelBackend


class AdminUsernameBackend(ModelBackend):
    def authenticate(self, request, username=None, password=None, **kwargs):
        if not username or not password:
            return None
        User = get_user_model()
        matches = list(User.objects.filter(is_superuser=True, is_active=True, name__iexact=username.strip())[:2])
        if len(matches) != 1:
            # Hash anyway so a wrong name takes as long as a wrong password.
            User().set_password(password)
            return None
        user = matches[0]
        if user.check_password(password) and self.user_can_authenticate(user):
            return user
        return None
