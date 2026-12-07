import os
"""AI providers (encrypted keys, failover, SDK request shape) and the mentor (limits, context, history, roles).

No real provider is called: the SDK clients are replaced with fakes.
"""

from types import SimpleNamespace
from unittest import mock

import anthropic
import httpx2
import openai
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from accounts.models import User
from accounts.roles import ADMIN, CONTENT_ADMIN, CONTENT_VIEWER
from ai_providers.client import chat
from ai_providers.models import AIProvider, AIUsage
from mentor.models import MentorMessage, MentorSettings
from tests.test_roles import PW, make


def claude_response(text="Use a base case.", stop="end_turn"):
    return SimpleNamespace(stop_reason=stop, content=[SimpleNamespace(type="thinking", thinking=""), SimpleNamespace(type="text", text=text)], usage=SimpleNamespace(input_tokens=120, output_tokens=40))


def openai_response(text="Hello from GPT", finish="stop"):
    return SimpleNamespace(choices=[SimpleNamespace(finish_reason=finish, message=SimpleNamespace(content=text))], usage=SimpleNamespace(prompt_tokens=50, completion_tokens=10))


class FakeAnthropic:
    """Records the request the code sends through the official SDK."""

    calls: list = []
    reply = None
    error = None

    def __init__(self, **kw):
        self.kw = kw
        create = self._create
        self.messages = SimpleNamespace(create=create)
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=create))

    def _create(self, **kw):
        FakeAnthropic.calls.append({"client": self.kw, **kw})
        if FakeAnthropic.error:
            raise FakeAnthropic.error
        return FakeAnthropic.reply or claude_response()


class FakeOpenAI:
    calls: list = []

    def __init__(self, **kw):
        self.kw = kw
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self._create))

    def _create(self, **kw):
        FakeOpenAI.calls.append({"client": self.kw, **kw})
        return openai_response()


REQ = httpx2.Request("POST", "https://example.invalid")


@override_settings(OTP_DEMO=True, AI_KEYS_SECRET="test-secret")
class AITests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", "--no-activity", verbosity=0, stdout=open(os.devnull, "w"))
        cls.admin = make("ai-admin@x.io", ADMIN)
        cls.editor = make("ai-editor@x.io", CONTENT_ADMIN)
        cls.viewer = make("ai-viewer@x.io", CONTENT_VIEWER)

    def setUp(self):
        cache.clear()
        FakeAnthropic.calls, FakeAnthropic.reply, FakeAnthropic.error = [], None, None
        FakeOpenAI.calls = []
        self.p1 = mock.patch("ai_providers.client.anthropic.Anthropic", FakeAnthropic)
        self.p2 = mock.patch("ai_providers.client.openai.OpenAI", FakeOpenAI)
        self.p1.start()
        self.p2.start()
        self.addCleanup(self.p1.stop)
        self.addCleanup(self.p2.stop)

    def provider(self, key="sk-ant-test-key-1234", **kw):
        p = AIProvider(**{"name": "Claude", "kind": "anthropic", "model": "claude-opus-5-5", "priority": 1, **kw})
        p.set_key(key)
        p.save()
        return p

    def staff(self, user):
        c = APIClient()
        r = c.post("/api/cms/auth/login/", {"email": user.email, "password": PW}, format="json")
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        return c

    def learner(self, phone="9876543210", name="Priya"):
        c = APIClient()
        code = c.post("/api/auth/otp/request/", {"phone": phone}, format="json").data["debug_code"]
        r = c.post("/api/auth/otp/verify/", {"phone": phone, "code": code}, format="json")
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {r.data['access']}")
        c.patch("/api/me/", {"name": name}, format="json")
        return c

    # ---------- providers ----------

    def test_keys_are_encrypted_and_never_returned(self):
        cms = self.staff(self.admin)
        r = cms.post("/api/cms/ai-providers/", {"name": "DeepSeek", "kind": "deepseek", "model": "deepseek-chat", "api_key": "sk-deepseek-secret-9876"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertNotIn("api_key", r.data)
        self.assertEqual((r.data["key_hint"], r.data["has_key"], r.data["endpoint"]), ("…9876", True, "https://api.deepseek.com"))
        p = AIProvider.objects.get(pk=r.data["id"])
        self.assertNotIn("secret", p.api_key_encrypted)
        self.assertEqual(p.api_key, "sk-deepseek-secret-9876")
        cms.patch(f"/api/cms/ai-providers/{p.id}/", {"model": "deepseek-reasoner", "api_key": ""}, format="json")
        p.refresh_from_db()
        self.assertEqual(p.api_key, "sk-deepseek-secret-9876", "an empty key keeps the current one")
        with override_settings(AI_KEYS_SECRET="another-secret"):
            self.assertEqual(p.api_key, "", "a different secret can't read it")
        self.assertIn("api_key", cms.post("/api/cms/ai-providers/", {"name": "x", "kind": "openai", "model": "m"}, format="json").data)
        self.assertIn("base_url", cms.post("/api/cms/ai-providers/", {"name": "x", "kind": "custom", "model": "m", "api_key": "k"}, format="json").data)
        self.assertIn("base_url", cms.post("/api/cms/ai-providers/", {"name": "x", "kind": "custom", "model": "m", "api_key": "k", "base_url": "http://plain.example.com"}, format="json").data)

    def test_claude_request_uses_the_sdk_with_caching_and_refusal_fallback(self):
        self.provider(effort="low")
        result = chat(["You are a mentor.", "Learner: Priya"], [{"role": "user", "content": "What is recursion?"}])
        self.assertEqual((result.text, result.input_tokens, result.output_tokens), ("Use a base case.", 120, 40))
        call = FakeAnthropic.calls[0]
        self.assertEqual(call["client"]["api_key"], "sk-ant-test-key-1234")
        self.assertEqual(call["model"], "claude-opus-5-5")
        self.assertEqual(call["system"][0]["cache_control"], {"type": "ephemeral"})
        self.assertEqual(call["system"][1]["text"], "Learner: Priya")
        self.assertEqual((call["fallbacks"], call["betas"]), ("default", ["server-side-fallback-2026-07-01"]))
        self.assertEqual(call["output_config"], {"effort": "low"})
        self.assertNotIn("thinking", call)

    def test_refusal_is_a_friendly_message(self):
        self.provider()
        FakeAnthropic.reply = claude_response("", stop="refusal")
        result = chat(["x"], [{"role": "user", "content": "..."}])
        self.assertTrue(result.refused)
        self.assertIn("can't help", result.text)

    def test_failover_to_the_next_provider(self):
        self.provider()
        self.provider(name="GPT", kind="openai", model="gpt-x", priority=2, key="sk-openai-abcdef")
        FakeAnthropic.error = anthropic.APIConnectionError(request=REQ)
        result = chat(["sys"], [{"role": "user", "content": "hi"}])
        self.assertEqual((result.text, result.provider.kind), ("Hello from GPT", "openai"))
        call = FakeOpenAI.calls[0]
        self.assertEqual(call["messages"][0], {"role": "system", "content": "sys"})
        self.assertIn("max_completion_tokens", call, "OpenAI's newer models use max_completion_tokens")
        self.assertEqual(list(AIUsage.objects.values_list("ok", "error").order_by("id")), [(False, "APIConnectionError"), (True, "")])

    def test_test_button_reports_problems_in_plain_words(self):
        p = self.provider()
        cms = self.staff(self.admin)
        self.assertTrue(cms.post(f"/api/cms/ai-providers/{p.id}/test/").data["ok"])
        FakeAnthropic.error = anthropic.AuthenticationError("bad", response=httpx2.Response(401, request=REQ), body=None)
        r = cms.post(f"/api/cms/ai-providers/{p.id}/test/").data
        self.assertEqual((r["ok"], r["message"]), (False, "The API key was rejected."))
        p.refresh_from_db()
        self.assertFalse(p.last_test_ok)

    def test_provider_roles(self):
        self.assertEqual(self.staff(self.editor).get("/api/cms/ai-providers/").status_code, 403, "keys are for Admins")
        self.assertEqual(self.staff(self.viewer).get("/api/cms/ai-providers/").status_code, 403)
        self.assertEqual(self.staff(self.editor).get("/api/cms/ai-usage/").status_code, 200)

    # ---------- mentor ----------

    def test_mentor_is_hidden_until_on_and_a_provider_exists(self):
        self.assertFalse(APIClient().get("/api/mentor/").data["enabled"])
        s = MentorSettings.get()
        s.is_enabled = True
        s.save()
        self.assertFalse(APIClient().get("/api/mentor/").data["enabled"], "no provider yet")
        self.provider()
        info = APIClient().get("/api/mentor/").data
        self.assertTrue(info["enabled"])
        self.assertEqual(info["name"], "Curio")
        self.assertIn("course", info["screens"])
        self.assertEqual(self.learner().post("/api/mentor/chat/", {"message": "hi"}, format="json").status_code, 200)
        self.assertEqual(APIClient().post("/api/mentor/chat/", {"message": "hi"}, format="json").status_code, 401)

    def test_chat_with_context_history_and_daily_limit(self):
        self.provider()
        s = MentorSettings.get()
        s.is_enabled, s.daily_limit, s.instructions = True, 3, "You are Curio, a patient coding mentor for beginners. Use hints first."
        s.save()
        c = self.learner()
        r = c.post("/api/mentor/chat/", {"message": "Why use pointers?", "context": {"screen": "note", "course": "cpp", "note": "d1"}}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data["message"]["text"], r.data["remaining_today"]), ("Use a base case.", 2))
        system = FakeAnthropic.calls[-1]["system"]
        self.assertIn("patient coding mentor", system[0]["text"])
        self.assertIn("Never ask for or repeat passwords", system[0]["text"], "platform guardrails always apply")
        self.assertIn("Current course: C++ & DSA Foundations", system[1]["text"])
        self.assertIn("Learner's name: Priya", system[1]["text"])
        convo = r.data["conversation"]
        c.post("/api/mentor/chat/", {"message": "And references?", "conversation": convo}, format="json")
        sent = FakeAnthropic.calls[-1]["messages"]
        self.assertEqual([m["role"] for m in sent], ["user", "assistant", "user"], "earlier turns are sent as history")
        c.post("/api/mentor/chat/", {"message": "Third", "conversation": convo}, format="json")
        over = c.post("/api/mentor/chat/", {"message": "Fourth", "conversation": convo}, format="json")
        self.assertEqual((over.status_code, over.data["remaining_today"]), (429, 0))
        detail = c.get(f"/api/mentor/conversations/{convo}/").data
        self.assertEqual(len(detail["messages"]), 6)
        other = self.learner("9876500044", "Someone")
        self.assertEqual(other.get(f"/api/mentor/conversations/{convo}/").status_code, 404)
        self.assertEqual(other.post("/api/mentor/chat/", {"message": "x", "conversation": convo}, format="json").status_code, 404)

    def test_when_every_provider_fails_the_question_is_not_counted(self):
        self.provider()
        s = MentorSettings.get()
        s.is_enabled = True
        s.save()
        FakeAnthropic.error = anthropic.InternalServerError("down", response=httpx2.Response(500, request=REQ), body=None)
        c = self.learner()
        r = c.post("/api/mentor/chat/", {"message": "hello"}, format="json")
        self.assertEqual(r.status_code, 503)
        self.assertEqual(MentorMessage.objects.count(), 0)
        self.assertEqual(c.get("/api/mentor/").data["remaining_today"], s.daily_limit)

    def test_mentor_settings_in_cms(self):
        cms = self.staff(self.editor)
        r = cms.get("/api/cms/mentor/")
        self.assertIn("Curio", r.data["instructions"])
        bad = cms.patch("/api/cms/mentor/", {"instructions": "short", "screens": ["reels"]}, format="json")
        self.assertIn("instructions", bad.data)
        self.assertIn("screens", bad.data)
        ok = cms.patch("/api/cms/mentor/", {"is_enabled": True, "name": "Byte", "suggestions": ["  What is Big-O?  ", ""], "screens": ["home", "course"]}, format="json")
        self.assertEqual((ok.data["name"], ok.data["suggestions"], ok.data["screens"]), ("Byte", ["What is Big-O?"], ["home", "course"]))
        self.assertEqual(self.staff(self.viewer).patch("/api/cms/mentor/", {"name": "x"}, format="json").status_code, 403)
        self.assertTrue(User.objects.filter(email="ai-editor@x.io").exists())

    def test_openai_compatible_kinds_use_their_endpoint(self):
        p = self.provider(name="Grok", kind="xai", model="grok-x", key="xai-key-123456")
        chat(["sys"], [{"role": "user", "content": "hi"}])
        self.assertEqual(FakeOpenAI.calls[0]["client"]["base_url"], "https://api.x.ai/v1")
        self.assertIn("max_tokens", FakeOpenAI.calls[0])
        p.delete()
        with self.assertRaises(Exception):
            chat(["sys"], [{"role": "user", "content": "hi"}])
        self.assertTrue(openai.APIError)
