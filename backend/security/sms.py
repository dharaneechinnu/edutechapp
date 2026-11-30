"""SMS providers for login codes. The active one is chosen in the CMS (SmsSettings); keys stay in env vars.

Two kinds of provider:
- "we generate": we make the code, the provider only delivers it (Console, MSG91). We check it ourselves.
- "provider generates": the provider makes, sends and checks the code (Message Central VerifyNow).

!! The MSG91 and Message Central request formats below follow their public APIs (OTP v5 and VerifyNow v3)
!! but were written without access to their docs from this environment. Check each URL and parameter
!! against your provider dashboard docs before going live; they are all in this one file.
"""

import base64
import json
import logging
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass

from django.conf import settings
from django.core.cache import cache

log = logging.getLogger("curiomate.security")
TIMEOUT = 10


class SmsError(Exception):
    """Delivery failed. The message is safe to show to staff, never contains secrets."""


@dataclass
class Sent:
    ref: str = ""  # provider's id for this send (used by providers that check codes themselves)


def _http(method: str, url: str, headers: dict, body: dict | None = None) -> dict:
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={"Accept": "application/json", **headers})
    if data is not None:
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            return json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        try:
            return json.loads(e.read() or b"{}") | {"_status": e.code}
        except ValueError:
            raise SmsError(f"Provider answered HTTP {e.code}") from None
    except (urllib.error.URLError, TimeoutError) as e:
        raise SmsError(f"Provider unreachable: {getattr(e, 'reason', e)}") from None


class Provider:
    key = ""
    label = ""
    generates_code = False  # True = provider makes and checks the code

    def configured(self) -> bool:
        return True

    def send(self, phone: str, code: str | None) -> Sent:
        raise NotImplementedError

    def check(self, phone: str, ref: str, code: str) -> bool:
        raise NotImplementedError


class ConsoleSms(Provider):
    """Development only: prints the code to the server log."""

    key, label = "console", "Console (development)"

    def send(self, phone, code):
        log.warning("Login code for ******%s: %s", phone[-4:], code)
        return Sent()


class Msg91(Provider):
    """MSG91 OTP API v5. We pass our own code with `otp`; the DLT-approved template must contain ##OTP##."""

    key, label = "msg91", "MSG91"
    URL = "https://control.msg91.com/api/v5/otp"

    def configured(self):
        return bool(settings.MSG91_AUTH_KEY and settings.MSG91_TEMPLATE_ID)

    def send(self, phone, code):
        q = urllib.parse.urlencode({"template_id": settings.MSG91_TEMPLATE_ID, "mobile": f"91{phone}", "otp": code, "otp_expiry": settings.OTP_TTL_SECONDS // 60})
        d = _http("POST", f"{self.URL}?{q}", {"authkey": settings.MSG91_AUTH_KEY}, body={})
        if d.get("type") != "success":
            raise SmsError(f"MSG91: {d.get('message', 'send failed')}")
        return Sent(ref=str(d.get("request_id", "")))


class MessageCentral(Provider):
    """Message Central VerifyNow v3. It generates, sends and validates the code; we keep its verificationId."""

    key, label = "messagecentral", "Message Central"
    generates_code = True
    BASE = "https://cpaas.messagecentral.com"

    def configured(self):
        return bool(settings.MESSAGECENTRAL_CUSTOMER_ID and settings.MESSAGECENTRAL_PASSWORD)

    def _token(self) -> str:
        token = cache.get("mc:token")
        if token:
            return token
        q = urllib.parse.urlencode({
            "customerId": settings.MESSAGECENTRAL_CUSTOMER_ID,
            "key": base64.b64encode(settings.MESSAGECENTRAL_PASSWORD.encode()).decode(),
            "scope": "NEW",
            "country": settings.MESSAGECENTRAL_COUNTRY,
        })
        d = _http("GET", f"{self.BASE}/auth/v1/authentication/token?{q}", {})
        token = d.get("token")
        if not token:
            raise SmsError("Message Central: could not get a token (check customer id and password)")
        cache.set("mc:token", token, 60 * 30)
        return token

    def send(self, phone, code):
        q = urllib.parse.urlencode({
            "countryCode": settings.MESSAGECENTRAL_COUNTRY,
            "customerId": settings.MESSAGECENTRAL_CUSTOMER_ID,
            "flowType": "SMS",
            "mobileNumber": phone,
            "otpLength": settings.OTP_LENGTH,
        })
        d = _http("POST", f"{self.BASE}/verification/v3/send?{q}", {"authToken": self._token()})
        ref = (d.get("data") or {}).get("verificationId")
        if d.get("responseCode") != 200 or not ref:
            raise SmsError(f"Message Central: {d.get('message', 'send failed')}")
        return Sent(ref=str(ref))

    def check(self, phone, ref, code):
        q = urllib.parse.urlencode({
            "countryCode": settings.MESSAGECENTRAL_COUNTRY,
            "mobileNumber": phone,
            "verificationId": ref,
            "customerId": settings.MESSAGECENTRAL_CUSTOMER_ID,
            "code": code,
        })
        d = _http("GET", f"{self.BASE}/verification/v3/validateOtp?{q}", {"authToken": self._token()})
        return d.get("responseCode") == 200 and (d.get("data") or {}).get("verificationStatus") == "VERIFICATION_COMPLETED"


PROVIDERS: dict[str, Provider] = {p.key: p for p in (ConsoleSms(), Msg91(), MessageCentral())}


def active_provider() -> Provider:
    """The provider picked in the CMS, else SMS_PROVIDER from settings."""
    from .models import SmsSettings

    key = SmsSettings.current().provider or settings.SMS_PROVIDER
    return PROVIDERS.get(key, PROVIDERS["console"])
