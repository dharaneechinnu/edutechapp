"""Login endpoints for the app (phone + OTP) and the CMS (email + password), plus logout."""

import re

from django.db.models import Q
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView

from accounts.models import User
from accounts.serializers import MeSerializer

from .models import mask
from .services import LoginError, audit, clear_failures, lock_message, locked_for, record_failure, request_otp, verify_otp


def normalise_phone(value: str) -> str:
    digits = re.sub(r"\D", "", value or "")
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    if not re.fullmatch(r"[6-9]\d{9}", digits):
        raise serializers.ValidationError("Enter a valid 10-digit mobile number.")
    return digits


class PhoneIn(serializers.Serializer):
    phone = serializers.CharField(max_length=20)

    def validate_phone(self, v):
        return normalise_phone(v)


class CodeIn(PhoneIn):
    code = serializers.RegexField(r"^\d{4,8}$", error_messages={"invalid": "Enter the code from the SMS."})


class StaffIn(serializers.Serializer):
    """`username` is the staff member's name or the part of their email before the @.
    A full email works too, as `username` or as the older `email` field."""

    username = serializers.CharField(max_length=254, required=False, trim_whitespace=True)
    email = serializers.CharField(max_length=254, required=False, trim_whitespace=True)
    password = serializers.CharField(max_length=200, trim_whitespace=False)


def tokens_for(user) -> dict:
    refresh = RefreshToken.for_user(user)
    return {"access": str(refresh.access_token), "refresh": str(refresh)}


def error(e: LoginError) -> Response:
    headers = {"Retry-After": str(e.retry_after)} if e.retry_after else None
    return Response({"detail": str(e)}, status=e.status, headers=headers)


class Public(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]


class OtpRequestView(Public):
    """Step 1 · send a code. Demo numbers get none; their code is fixed or any."""

    throttle_scope = "otp_request"

    def post(self, request):
        s = PhoneIn(data=request.data)
        s.is_valid(raise_exception=True)
        try:
            r = request_otp(request, s.validated_data["phone"])
        except LoginError as e:
            return error(e)
        body = {"sent": True, "phone": r.phone, "length": r.length, "expires_in": r.expires_in, "resend_in": r.resend_in}
        if r.debug_code:
            body["debug_code"] = r.debug_code
        return Response(body)


class OtpVerifyView(Public):
    """Step 2 · check the code, create the account on first login, return tokens."""

    throttle_scope = "otp_verify"

    def post(self, request):
        s = CodeIn(data=request.data)
        s.is_valid(raise_exception=True)
        phone, code = s.validated_data["phone"], s.validated_data["code"]
        try:
            demo = verify_otp(request, phone, code)
        except LoginError as e:
            return error(e)

        user = User.objects.filter(phone=phone).first()
        created = user is None
        if created:
            email = (demo.email or None) if demo else None
            if email and User.objects.filter(email__iexact=email).exists():
                email = None  # emails are unique; another account already uses this one
            user = User.objects.create_user(phone, is_demo=bool(demo), name=demo.name if demo else "", email=email)
        elif demo and not user.name:
            user.name = demo.name
            user.save(update_fields=["name"])
        if not user.is_active:
            audit(request, "otp_bad", mask(phone), user, "account turned off")
            return Response({"detail": "This account is turned off. Contact support."}, status=status.HTTP_403_FORBIDDEN)
        audit(request, "demo_login" if demo else "otp_ok", mask(phone), user)
        return Response({**tokens_for(user), "is_new": created or not user.name, "user": MeSerializer(user).data})


def staff_for(name: str):
    """The active staff account a sign-in name points to, or None when none or several match."""
    staff = User.objects.filter(is_active=True).exclude(role="")
    if "@" in name:
        return staff.filter(email__iexact=name).first()
    matches = list(staff.filter(Q(name__iexact=name) | Q(email__istartswith=f"{name}@"))[:2])
    return matches[0] if len(matches) == 1 else None


class StaffLoginView(Public):
    """CMS login. Staff only, strong passwords, lockout after repeated failures."""

    throttle_scope = "staff_login"

    def post(self, request):
        s = StaffIn(data=request.data)
        s.is_valid(raise_exception=True)
        name = (s.validated_data.get("username") or s.validated_data.get("email") or "").strip()
        if not name:
            return Response({"detail": "Enter your username and password."}, status=status.HTTP_400_BAD_REQUEST)
        user = staff_for(name)
        # Lock by account when we know it, so trying name, email and alias does not get more guesses.
        email = (user.email if user else name).lower()
        wait = locked_for(email)
        if wait:
            return error(LoginError(lock_message(wait), 429, wait))
        if not user or not user.check_password(s.validated_data["password"]):
            audit(request, "staff_bad", email, user)
            locked = record_failure(request, email, email, user)
            if locked:
                return error(LoginError(lock_message(locked), 429, locked))
            return Response({"detail": "Wrong username or password."}, status=status.HTTP_400_BAD_REQUEST)
        clear_failures(email)
        audit(request, "staff_ok", email, user)
        return Response({
            **tokens_for(user),
            "user": {"id": user.id, "name": user.name or user.email, "email": user.email, "role": user.role, "role_label": user.role_label},
            "must_change_password": user.must_change_password,
        })


class SafeRefreshSerializer(TokenRefreshSerializer):
    """Refresh only for accounts that are still on."""

    def validate(self, attrs):
        token = RefreshToken(attrs["refresh"])
        user = User.objects.filter(id=token.get("user_id")).first()
        if not user or not user.is_active:
            raise TokenError("Account not available")
        return super().validate(attrs)


class RefreshView(TokenRefreshView):
    serializer_class = SafeRefreshSerializer


class LogoutView(APIView):
    """Block this device's refresh token."""

    def post(self, request):
        try:
            RefreshToken(request.data.get("refresh", "")).blacklist()
        except TokenError:
            pass  # already invalid: the device is logged out either way
        audit(request, "logout", mask(request.user.phone), request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


def revoke_all(user) -> int:
    n = 0
    for t in OutstandingToken.objects.filter(user=user):
        _, made = BlacklistedToken.objects.get_or_create(token=t)
        n += made
    return n


class LogoutAllView(APIView):
    """Sign out every device of this account."""

    def post(self, request):
        n = revoke_all(request.user)
        audit(request, "logout_all", mask(request.user.phone), request.user, f"{n} sessions")
        return Response({"signed_out": n})
