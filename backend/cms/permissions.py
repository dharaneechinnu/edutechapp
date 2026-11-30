from rest_framework.permissions import SAFE_METHODS, BasePermission

from accounts.roles import can


class CmsArea(BasePermission):
    """Each CMS view names its area (`cms_area`); the user's role decides read and write access."""

    message = "Your role can't do this."

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated and user.is_active and user.role):
            return False
        if user.must_change_password and not getattr(view, "allow_before_password_change", False):
            self.message = "Set a new password first."
            return False
        if getattr(view, "any_staff", False):  # own account: who am I, change my password
            return True
        write = request.method not in SAFE_METHODS
        area = getattr(view, "cms_area", "content")
        if not write:
            area = getattr(view, "cms_read_area", area)  # e.g. content roles may read the language list
        return can(user, area, write=write)
