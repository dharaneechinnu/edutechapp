"""CMS team: who is signed in, password change, and managing staff by role."""

import secrets

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from accounts.roles import CAN_MANAGE, LABEL, can_manage, permissions
from security.services import audit
from security.views import revoke_all

from .permissions import CmsArea


def check_password(value, user=None):
    try:
        validate_password(value, user)
    except DjangoValidationError as e:
        raise serializers.ValidationError(list(e.messages)) from None
    return value


class MeView(APIView):
    """GET /api/cms/me/ → who I am, my role and what I may do. Any staff role, even before a password change."""

    permission_classes = [IsAuthenticated, CmsArea]
    any_staff = True
    allow_before_password_change = True

    def get(self, request):
        u = request.user
        return Response({
            "id": u.id, "name": u.name or u.email, "email": u.email, "role": u.role, "role_label": u.role_label,
            "must_change_password": u.must_change_password, **permissions(u),
        })


class PasswordIn(serializers.Serializer):
    current = serializers.CharField(trim_whitespace=False)
    new = serializers.CharField(trim_whitespace=False, max_length=128)


class PasswordView(APIView):
    """POST /api/cms/me/password/ {current, new}. Signs out every other session."""

    permission_classes = [IsAuthenticated, CmsArea]
    any_staff = True
    allow_before_password_change = True

    def post(self, request):
        s = PasswordIn(data=request.data)
        s.is_valid(raise_exception=True)
        u = request.user
        if not u.check_password(s.validated_data["current"]):
            return Response({"current": ["Current password is wrong."]}, status=status.HTTP_400_BAD_REQUEST)
        if s.validated_data["new"] == s.validated_data["current"]:
            return Response({"new": ["Pick a different password."]}, status=status.HTTP_400_BAD_REQUEST)
        check_password(s.validated_data["new"], u)
        u.set_password(s.validated_data["new"])
        u.must_change_password = False
        u.save(update_fields=["password", "must_change_password"])
        revoke_all(u)
        audit(request, "password_changed", u.email, u)
        from security.views import tokens_for

        return Response({"ok": True, **tokens_for(u)})


class StaffOut(serializers.ModelSerializer):
    role_label = serializers.CharField(read_only=True)
    created_by_name = serializers.SerializerMethodField()
    can_manage = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "name", "email", "role", "role_label", "is_active", "must_change_password", "last_login", "date_joined", "created_by_name", "can_manage"]

    def get_created_by_name(self, u):
        return (u.created_by.name or u.created_by.email) if u.created_by_id else None

    def get_can_manage(self, u):
        actor = self.context["request"].user
        return can_manage(actor, u.role, u)


class StaffCreate(serializers.Serializer):
    name = serializers.CharField(max_length=40)
    email = serializers.EmailField()
    role = serializers.ChoiceField(choices=list(LABEL))
    password = serializers.CharField(trim_whitespace=False, max_length=128)

    def validate_email(self, v):
        if User.objects.filter(email__iexact=v).exists():
            raise serializers.ValidationError("Someone already uses this email.")
        return v.lower()

    def validate_password(self, v):
        return check_password(v)


class StaffUpdate(serializers.Serializer):
    name = serializers.CharField(max_length=40, required=False)
    role = serializers.ChoiceField(choices=list(LABEL), required=False)
    is_active = serializers.BooleanField(required=False)


class StaffViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    """Team. Admins and Super admins only; each can manage only the roles below or equal to what CAN_MANAGE allows."""

    permission_classes = [IsAuthenticated, CmsArea]
    cms_area = "team"
    serializer_class = StaffOut
    pagination_class = None

    def get_queryset(self):
        return User.objects.exclude(role="").select_related("created_by").order_by("-date_joined")

    def create(self, request):
        s = StaffCreate(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        if not can_manage(request.user, d["role"]):
            return Response({"role": [f"You can't create a {LABEL[d['role']]}."]}, status=status.HTTP_403_FORBIDDEN)
        user = User(
            phone=f"staff{secrets.token_hex(5)}",  # staff sign in with email; phone is only an internal id
            email=d["email"], name=d["name"], role=d["role"], must_change_password=True, created_by=request.user,
        )
        user.set_password(d["password"])
        user.save()
        audit(request, "staff_created", d["email"], user, f"{LABEL[d['role']]} by {request.user.email}")
        return Response(StaffOut(user, context={"request": request}).data, status=status.HTTP_201_CREATED)

    def partial_update(self, request, pk=None):
        target = self.get_object()
        s = StaffUpdate(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        new_role = d.get("role", target.role)
        if not can_manage(request.user, new_role, target):
            return Response({"detail": "You can't change this person."}, status=status.HTTP_403_FORBIDDEN)
        changes = []
        if "name" in d:
            target.name = d["name"]
        if new_role != target.role:
            changes.append(f"role {target.role_label} → {LABEL[new_role]}")
            target.role = new_role
        if "is_active" in d and d["is_active"] != target.is_active:
            target.is_active = d["is_active"]
            changes.append("turned on" if target.is_active else "turned off")
        target.save()
        if changes:
            revoke_all(target)  # new rights apply from the next sign-in
            kind = "staff_disabled" if "turned off" in changes else "staff_changed"
            audit(request, kind, target.email, target, f"{', '.join(changes)} by {request.user.email}")
        return Response(StaffOut(target, context={"request": request}).data)

    @action(detail=True, methods=["post"], url_path="reset-password")
    def reset_password(self, request, pk=None):
        target = self.get_object()
        if not can_manage(request.user, target.role, target):
            return Response({"detail": "You can't change this person."}, status=status.HTTP_403_FORBIDDEN)
        password = check_password(str(request.data.get("password", "")), target)
        target.set_password(password)
        target.must_change_password = True
        target.save(update_fields=["password", "must_change_password"])
        revoke_all(target)
        audit(request, "password_reset", target.email, target, f"by {request.user.email}")
        return Response({"ok": True})


__all__ = ["MeView", "PasswordView", "StaffViewSet", "CAN_MANAGE"]
