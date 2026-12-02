"""Talk to whichever AI provider is configured. Enabled providers are tried in priority order (failover).

Claude uses the official `anthropic` SDK; every other provider uses the official `openai` SDK against its
OpenAI-compatible endpoint. Message text is never logged; AIUsage keeps only counts and error classes.
"""

import logging
import time
from dataclasses import dataclass

import anthropic
import openai
from django.utils import timezone

from .models import AIProvider, AIUsage

log = logging.getLogger(__name__)

# Models that accept Anthropic's server-side refusal fallback ("default" picks the fallback by category).
CLAUDE_FALLBACK_MODELS = {"claude-fable-5-2", "claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5"}
# Models that accept output_config.effort.
CLAUDE_EFFORT_PREFIXES = ("claude-fable-5", "claude-mythos-5", "claude-opus-5", "claude-opus-4-8", "claude-opus-4-7", "claude-opus-4-6", "claude-opus-4-5", "claude-sonnet-5", "claude-sonnet-4-6", "claude-haiku-5")

REFUSED = "I can't help with that one. Try asking about the code or the topic you're learning."


class AIUnavailable(Exception):
    """No provider is set up, or every provider failed. Safe to show a friendly message."""


@dataclass
class ChatResult:
    text: str
    provider: AIProvider
    input_tokens: int = 0
    output_tokens: int = 0
    latency_ms: int = 0
    refused: bool = False


def _claude(p: AIProvider, system: list[str], messages: list[dict], max_tokens: int):
    client = anthropic.Anthropic(api_key=p.api_key, timeout=float(p.timeout_seconds), max_retries=1)
    blocks = [{"type": "text", "text": system[0], "cache_control": {"type": "ephemeral"}}]  # stable instructions first (cacheable)
    blocks += [{"type": "text", "text": s} for s in system[1:] if s]  # per-request context after the breakpoint
    kwargs = {"model": p.model, "max_tokens": max_tokens, "system": blocks, "messages": messages}
    if p.effort and p.model.startswith(CLAUDE_EFFORT_PREFIXES):
        kwargs["output_config"] = {"effort": p.effort}
    if p.model in CLAUDE_FALLBACK_MODELS:
        resp = client.beta.messages.create(**kwargs, betas=["server-side-fallback-2026-07-01"], fallbacks="default")
    else:
        resp = client.messages.create(**kwargs)
    if resp.stop_reason == "refusal":
        return REFUSED, resp.usage.input_tokens, resp.usage.output_tokens, True
    text = "".join(b.text for b in resp.content if b.type == "text").strip()
    return text, resp.usage.input_tokens, resp.usage.output_tokens, False


def _openai_compatible(p: AIProvider, system: list[str], messages: list[dict], max_tokens: int):
    client = openai.OpenAI(api_key=p.api_key, base_url=p.endpoint or None, timeout=float(p.timeout_seconds), max_retries=1)
    convo = [{"role": "system", "content": "\n\n".join(s for s in system if s)}, *messages]
    # OpenAI's newer models take max_completion_tokens; most compatible providers still read max_tokens.
    limit = {"max_completion_tokens": max_tokens} if p.kind == "openai" else {"max_tokens": max_tokens}
    resp = client.chat.completions.create(model=p.model, messages=convo, **limit)
    choice = resp.choices[0]
    usage = resp.usage
    if choice.finish_reason == "content_filter":
        return REFUSED, getattr(usage, "prompt_tokens", 0), getattr(usage, "completion_tokens", 0), True
    return (choice.message.content or "").strip(), getattr(usage, "prompt_tokens", 0) or 0, getattr(usage, "completion_tokens", 0) or 0, False


def call(p: AIProvider, system: list[str], messages: list[dict], max_tokens: int | None = None):
    """One provider, one request. Raises the SDK's own errors."""
    if not p.has_key or not p.api_key:
        raise AIUnavailable(f"{p.name} has no API key")
    fn = _claude if p.protocol == "anthropic" else _openai_compatible
    return fn(p, system, messages, max_tokens or p.max_output_tokens)


def chat(system: list[str], messages: list[dict], *, feature: str = "mentor", user=None, max_tokens: int | None = None) -> ChatResult:
    """Ask the first working provider. `system` = [stable instructions, per-request context, ...]."""
    providers = [p for p in AIProvider.objects.filter(is_enabled=True) if p.has_key]
    if not providers:
        raise AIUnavailable("No AI provider is set up")
    for p in providers:
        started = time.monotonic()
        try:
            text, tin, tout, refused = call(p, system, messages, max_tokens)
        except (anthropic.APIError, openai.APIError, AIUnavailable) as e:
            # Rate limits, outages, timeouts, a bad key or a wrong model: try the next provider.
            ms = int((time.monotonic() - started) * 1000)
            AIUsage.objects.create(provider=p, provider_label=str(p)[:80], feature=feature, user=user, ok=False, error=type(e).__name__[:60], latency_ms=ms)
            log.warning("AI provider %s failed: %s", p.id, type(e).__name__)
            continue
        ms = int((time.monotonic() - started) * 1000)
        AIUsage.objects.create(provider=p, provider_label=str(p)[:80], feature=feature, user=user, input_tokens=tin, output_tokens=tout, latency_ms=ms)
        if not text:
            text = "Sorry, I lost my train of thought. Could you ask that again?"
        return ChatResult(text=text, provider=p, input_tokens=tin, output_tokens=tout, latency_ms=ms, refused=refused)
    raise AIUnavailable("Every AI provider failed")


def test(p: AIProvider) -> tuple[bool, str, int]:
    """Send a tiny request to one provider and remember the result (for the CMS "Test" button)."""
    started = time.monotonic()
    try:
        text, *_ = call(p, ["You are a connection check. Reply with one word."], [{"role": "user", "content": "Reply with OK."}], max_tokens=512)
        ok, msg = True, f"Connected. Reply: {text[:60] or '(empty)'}"
    except AIUnavailable as e:
        ok, msg = False, str(e)
    except (anthropic.AuthenticationError, openai.AuthenticationError):
        ok, msg = False, "The API key was rejected."
    except (anthropic.NotFoundError, openai.NotFoundError):
        ok, msg = False, "Model or endpoint not found. Check the model ID."
    except (anthropic.RateLimitError, openai.RateLimitError):
        ok, msg = False, "Rate limited or out of credit."
    except (anthropic.APIConnectionError, openai.APIConnectionError):
        ok, msg = False, "Couldn't reach the provider (network or URL)."
    except (anthropic.APIStatusError, openai.APIStatusError) as e:
        ok, msg = False, f"Provider error {e.status_code}."
    ms = int((time.monotonic() - started) * 1000)
    p.last_test_ok, p.last_test_at, p.last_test_message = ok, timezone.now(), msg[:300]
    p.save(update_fields=["last_test_ok", "last_test_at", "last_test_message"])
    return ok, msg, ms
