"""AI providers the team configures in the CMS (Claude, ChatGPT, DeepSeek, Grok, Gemini, …). Keys are encrypted."""

from django.conf import settings
from django.db import models

from .crypto import decrypt, encrypt

# Everything except Anthropic speaks the OpenAI-compatible Chat Completions API.
KINDS = {
    "anthropic": {"label": "Claude (Anthropic)", "base_url": "", "protocol": "anthropic"},
    "openai": {"label": "ChatGPT (OpenAI)", "base_url": "https://api.openai.com/v1", "protocol": "openai"},
    "deepseek": {"label": "DeepSeek", "base_url": "https://api.deepseek.com", "protocol": "openai"},
    "xai": {"label": "Grok (xAI)", "base_url": "https://api.x.ai/v1", "protocol": "openai"},
    "gemini": {"label": "Gemini (Google)", "base_url": "https://generativelanguage.googleapis.com/v1beta/openai/", "protocol": "openai"},
    "mistral": {"label": "Mistral", "base_url": "https://api.mistral.ai/v1", "protocol": "openai"},
    "groq": {"label": "Groq", "base_url": "https://api.groq.com/openai/v1", "protocol": "openai"},
    "openrouter": {"label": "OpenRouter", "base_url": "https://openrouter.ai/api/v1", "protocol": "openai"},
    "custom": {"label": "Other (OpenAI-compatible)", "base_url": "", "protocol": "openai"},
}


class AIProvider(models.Model):
    """One configured provider. Enabled ones are tried in priority order; the next takes over if one fails."""

    EFFORTS = [("", "Model default"), ("low", "Low"), ("medium", "Medium"), ("high", "High")]

    name = models.CharField(max_length=60, help_text="Shown to staff, e.g. Claude main")
    kind = models.CharField(max_length=20, choices=[(k, v["label"]) for k, v in KINDS.items()])
    model = models.CharField(max_length=100, help_text="Model ID from the provider, e.g. claude-opus-5-5")
    base_url = models.URLField(blank=True, help_text="Only for Other / to override the default endpoint")
    api_key_encrypted = models.TextField(blank=True, editable=False)
    key_hint = models.CharField(max_length=12, blank=True, editable=False)
    is_enabled = models.BooleanField(default=True)
    priority = models.PositiveSmallIntegerField(default=1, help_text="1 is tried first")
    max_output_tokens = models.PositiveIntegerField(default=1500)
    timeout_seconds = models.PositiveSmallIntegerField(default=45)
    effort = models.CharField(max_length=10, choices=EFFORTS, blank=True, help_text="Claude only: how hard the model thinks")

    last_test_ok = models.BooleanField(null=True, blank=True)
    last_test_at = models.DateTimeField(null=True, blank=True)
    last_test_message = models.CharField(max_length=300, blank=True)
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["priority", "id"]

    def __str__(self):
        return f"{self.name} ({self.kind} · {self.model})"

    @property
    def protocol(self) -> str:
        return KINDS[self.kind]["protocol"]

    @property
    def endpoint(self) -> str:
        return self.base_url or KINDS[self.kind]["base_url"]

    def set_key(self, plain: str):
        plain = (plain or "").strip()
        self.api_key_encrypted = encrypt(plain)
        self.key_hint = f"…{plain[-4:]}" if len(plain) >= 8 else ("set" if plain else "")

    @property
    def api_key(self) -> str:
        return decrypt(self.api_key_encrypted)

    @property
    def has_key(self) -> bool:
        return bool(self.api_key_encrypted)


class AIUsage(models.Model):
    """One call to a provider: for cost, health and limits. No message text is stored here."""

    provider = models.ForeignKey(AIProvider, null=True, on_delete=models.SET_NULL, related_name="usage")
    provider_label = models.CharField(max_length=80, blank=True)
    feature = models.CharField(max_length=30, default="mentor")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    ok = models.BooleanField(default=True)
    error = models.CharField(max_length=60, blank=True, help_text="Error class, never the key or message text")
    input_tokens = models.PositiveIntegerField(default=0)
    output_tokens = models.PositiveIntegerField(default=0)
    latency_ms = models.PositiveIntegerField(default=0)
    created = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created"]
        indexes = [models.Index(fields=["feature", "created"])]
