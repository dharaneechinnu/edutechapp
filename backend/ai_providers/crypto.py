"""API keys are stored encrypted (Fernet: AES-128-CBC + HMAC). The key comes from AI_KEYS_SECRET."""

import base64
import hashlib

from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings


def _fernet() -> Fernet:
    secret = getattr(settings, "AI_KEYS_SECRET", "") or settings.SECRET_KEY  # production requires AI_KEYS_SECRET
    key = base64.urlsafe_b64encode(hashlib.sha256(f"curiomate-ai-keys:{secret}".encode()).digest())
    return Fernet(key)


def encrypt(plain: str) -> str:
    return _fernet().encrypt(plain.encode()).decode() if plain else ""


def decrypt(token: str) -> str:
    if not token:
        return ""
    try:
        return _fernet().decrypt(token.encode()).decode()
    except InvalidToken:
        return ""  # the secret changed: the key must be entered again
