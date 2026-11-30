"""Login rules in one place: limits, lockouts, demo accounts, providers, audit."""

import hashlib
import logging
from dataclasses import dataclass
from datetime import timedelta

from django.conf import settings
from django.core.cache import cache
from django.utils import timezone
from rest_framework.throttling import BaseThrottle

from .models import AuthEvent, DemoAccount, OtpCode, mask
from .sms import SmsError, active_provider

log = logging.getLogger("curiomate.security")


class LoginError(Exception):
    def __init__(self, message: str, status: int = 400, retry_after: int | None = None):
        super().__init__(message)
        self.status = status
        self.retry_after = retry_after


# ---------- request context & audit ----------

_ident = BaseThrottle()


def client_ip(request) -> str | None:
    """Real client IP, honouring NUM_PROXIES like DRF's throttles do."""
    ip = _ident.get_ident(request)
    return ip if ip and ip != "None" else None


def audit(request, kind: str, who: str = "", user=None, detail: str = ""):
    AuthEvent.objects.create(
        kind=kind,
        user=user,
        who=who,
        ip=client_ip(request),
        user_agent=(request.META.get("HTTP_USER_AGENT") or "")[:200],
        detail=detail[:200],
    )


# ---------- lockout (cache-backed; use Redis with several servers) ----------

def _key(kind: str, value: str) -> str:
    return f"sec:{kind}:{hashlib.sha256(value.lower().encode()).hexdigest()[:24]}"


def locked_for(subject: str) -> int:
    """Seconds left on a lockout, 0 if free."""
    until = cache.get(_key("lock", subject))
    return max(0, int(until - timezone.now().timestamp())) if until else 0


def record_failure(request, subject: str, who: str, user=None) -> int:
    k = _key("fail", subject)
    n = cache.get(k, 0) + 1
    cache.set(k, n, 60 * 60)
    if n >= settings.LOCKOUT_FAILURES:
        seconds = settings.LOCKOUT_MINUTES * 60
        cache.set(_key("lock", subject), timezone.now().timestamp() + seconds, seconds)
        cache.delete(k)
        audit(request, "locked", who, user, f"{n} failed tries")
        return seconds
    return 0


def clear_failures(subject: str):
    cache.delete(_key("fail", subject))


def lock_message(seconds: int) -> str:
    return f"Too many wrong tries. Try again in {max(1, round(seconds / 60))} min."


# ---------- OTP ----------

@dataclass
class OtpStart:
    phone: str
    length: int
    expires_in: int
    resend_in: int
    debug_code: str | None = None


def request_otp(request, phone: str) -> OtpStart:
    wait = locked_for(phone)
    if wait:
        raise LoginError(lock_message(wait), 429, wait)

    last = OtpCode.objects.filter(phone=phone).first()
    if last and (timezone.now() - last.created).total_seconds() < settings.OTP_RESEND_SECONDS:
        left = int(settings.OTP_RESEND_SECONDS - (timezone.now() - last.created).total_seconds())
        raise LoginError(f"Please wait {left}s before asking for a new code.", 429, left)
    hour_ago = timezone.now() - timedelta(hours=1)
    if OtpCode.objects.filter(phone=phone, created__gte=hour_ago).count() >= settings.OTP_MAX_PER_HOUR:
        raise LoginError("Too many codes asked for this number. Try again in an hour.", 429, 3600)

    OtpCode.objects.filter(phone=phone, used=False).update(used=True)  # only the newest code works
    demo = DemoAccount.objects.filter(phone=phone, is_active=True).first()
    if demo:
        OtpCode.objects.create(phone=phone, provider="demo", is_demo=True)
        audit(request, "otp_sent", mask(phone), detail="demo account, no SMS")
        return OtpStart(phone, settings.OTP_LENGTH, settings.OTP_TTL_SECONDS, settings.OTP_RESEND_SECONDS)

    provider = active_provider()
    if provider.key == "console" and not settings.SMS_ALLOW_CONSOLE:
        log.error("Console SMS selected in production; refusing to send")
        raise LoginError("Login by SMS is not available right now.", 503)
    code = None if provider.generates_code else OtpCode.new_code()
    try:
        sent = provider.send(phone, code)
    except SmsError as e:
        audit(request, "otp_send_failed", mask(phone), detail=f"{provider.key}: {e}")
        raise LoginError("Couldn't send the code. Try again in a minute.", 502) from None
    otp = OtpCode(phone=phone, provider=provider.key, provider_ref=sent.ref)
    if code:
        otp.set_code(code)
    otp.save()
    audit(request, "otp_sent", mask(phone), detail=provider.key)
    show = code if (settings.OTP_DEMO and code) else None  # development only
    return OtpStart(phone, settings.OTP_LENGTH, settings.OTP_TTL_SECONDS, settings.OTP_RESEND_SECONDS, show)


def verify_otp(request, phone: str, code: str) -> DemoAccount | None:
    """Raises LoginError if the code is wrong. Returns the demo account when it was a demo login."""
    wait = locked_for(phone)
    if wait:
        raise LoginError(lock_message(wait), 429, wait)
    otp = OtpCode.objects.filter(phone=phone, used=False).first()
    if not otp or otp.expired:
        raise LoginError("Code expired. Ask for a new one.")
    if otp.attempts >= settings.OTP_MAX_ATTEMPTS:
        raise LoginError("Too many tries for this code. Ask for a new one.", 429)

    otp.attempts += 1
    demo = DemoAccount.objects.filter(phone=phone, is_active=True).first() if otp.is_demo else None
    try:
        if demo:
            ok = demo.accepts(code)
        elif otp.provider_ref and not otp.code_hash:
            from .sms import PROVIDERS

            ok = PROVIDERS[otp.provider].check(phone, otp.provider_ref, code)
        else:
            ok = otp.matches(code)
    except SmsError as e:
        otp.save(update_fields=["attempts"])
        audit(request, "otp_send_failed", mask(phone), detail=f"check: {e}")
        raise LoginError("Couldn't check the code. Try again.", 502) from None

    if not ok:
        otp.save(update_fields=["attempts"])
        audit(request, "otp_bad", mask(phone), detail=f"try {otp.attempts}")
        locked = record_failure(request, phone, mask(phone))
        if locked:
            raise LoginError(lock_message(locked), 429, locked)
        raise LoginError("Wrong code. Try again.")

    otp.used = True
    otp.save(update_fields=["attempts", "used"])
    clear_failures(phone)
    if demo:
        demo.last_login = timezone.now()
        demo.save(update_fields=["last_login"])
    return demo
