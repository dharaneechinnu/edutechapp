import logging

from django.conf import settings
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from .models import OtpCode, User
from .serializers import MeSerializer, OtpRequestSerializer, OtpVerifySerializer, StaffLoginSerializer

log = logging.getLogger("curiomate")


def tokens_for(user):
    refresh = RefreshToken.for_user(user)
    return {"access": str(refresh.access_token), "refresh": str(refresh)}


class OtpRequestView(APIView):
    """Step 1: send a 4-digit code to the phone. In demo mode the code is logged and returned."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "otp_request"

    def post(self, request):
        s = OtpRequestSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        phone = s.validated_data["phone"]
        code = OtpCode.issue(phone)
        body = {"sent": True, "phone": phone, "expires_in": settings.OTP_TTL_SECONDS}
        if settings.OTP_DEMO:
            log.warning("Demo OTP for %s: %s", phone, code)
            body["debug_code"] = code
        # TODO: send via SMS provider when OTP_DEMO is off.
        return Response(body)


class OtpVerifyView(APIView):
    """Step 2: check the code and return JWT tokens. Creates the account on first login."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "otp_verify"

    def post(self, request):
        s = OtpVerifySerializer(data=request.data)
        s.is_valid(raise_exception=True)
        phone, code = s.validated_data["phone"], s.validated_data["code"]
        otp = OtpCode.objects.filter(phone=phone, used=False).first()
        if not otp or otp.expired:
            return Response({"detail": "Code expired. Request a new one."}, status=status.HTTP_400_BAD_REQUEST)
        if otp.attempts >= settings.OTP_MAX_ATTEMPTS:
            return Response({"detail": "Too many tries. Request a new code."}, status=status.HTTP_429_TOO_MANY_REQUESTS)
        if not otp.verify(code):
            return Response({"detail": "Wrong code. Try again."}, status=status.HTTP_400_BAD_REQUEST)
        user = User.objects.filter(phone=phone).first()
        created = user is None
        if created:
            user = User.objects.create_user(phone)
        if not user.is_active:
            return Response({"detail": "This account is disabled."}, status=status.HTTP_403_FORBIDDEN)
        return Response({**tokens_for(user), "is_new": created or not user.name, "user": MeSerializer(user).data})


class MeView(APIView):
    def get(self, request):
        return Response(MeSerializer(request.user).data)

    def patch(self, request):
        s = MeSerializer(request.user, data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        s.save()
        return Response(s.data)

    def delete(self, request):
        request.user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class StaffLoginView(APIView):
    """CMS login with email + password. Staff accounts only."""

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "staff_login"

    def post(self, request):
        s = StaffLoginSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        user = User.objects.filter(email__iexact=s.validated_data["email"], is_staff=True, is_active=True).first()
        if not user or not user.check_password(s.validated_data["password"]):
            return Response({"detail": "Wrong email or password."}, status=status.HTTP_400_BAD_REQUEST)
        return Response({**tokens_for(user), "user": {"id": user.id, "name": user.name or "Admin", "email": user.email}})
