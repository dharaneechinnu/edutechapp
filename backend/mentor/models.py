"""The AI mentor: settings the team writes in the CMS, and learners' conversations."""

from django.conf import settings
from django.db import models

SCREENS = ["home", "library", "settings", "course", "note", "player", "search", "streak", "notifications", "certificates"]

DEFAULT_INSTRUCTIONS = """You are Curio, the coding mentor inside Curiomate, an app where people learn to code (C++ & DSA, Python, SQL, full-stack web, AI engineering).

How to help:
- Explain simply first, then go deeper if asked. Use short paragraphs and small, runnable code examples in fenced code blocks with the language name.
- When a learner shares broken code, point to the line, say why it fails, and show the fix.
- For practice and quiz questions, guide with hints and questions before giving the full answer.
- Connect answers to what the learner is studying when that context is given.
- If you're not sure, say so. Never invent library functions or APIs.
- Stay on learning to code and tech careers. Politely steer other topics back.
- Reply in the learner's language when they write in it (English or Tamil)."""


class MentorSettings(models.Model):
    """One row. Everything the team controls about the mentor, without an app release."""

    is_enabled = models.BooleanField(default=False, help_text="Off = the floating button is hidden in the app")
    name = models.CharField(max_length=30, default="Curio")
    instructions = models.TextField(max_length=8000, default=DEFAULT_INSTRUCTIONS, help_text="The mentor's instructions (system prompt)")
    greeting = models.CharField(max_length=200, default="Hi! I'm Curio, your coding mentor. Ask me about any lesson, error or idea.")
    suggestions = models.JSONField(default=list, blank=True, help_text="Starter questions shown in an empty chat")
    daily_limit = models.PositiveSmallIntegerField(default=40, help_text="Messages per learner per day")
    max_message_chars = models.PositiveSmallIntegerField(default=2000)
    history_turns = models.PositiveSmallIntegerField(default=12, help_text="How many earlier messages the mentor sees")
    screens = models.JSONField(default=list, blank=True, help_text="Where the floating button shows; empty = default screens")
    updated = models.DateTimeField(auto_now=True)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        verbose_name_plural = "mentor settings"

    def __str__(self):
        return "Mentor settings"

    @classmethod
    def get(cls) -> "MentorSettings":
        obj, _ = cls.objects.get_or_create(pk=1, defaults={"suggestions": [
            "Explain recursion with a tiny example",
            "Why does my code give an index out of range error?",
            "What should I learn after Python basics?",
        ]})
        return obj


class Conversation(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="mentor_conversations", on_delete=models.CASCADE)
    title = models.CharField(max_length=80, blank=True)
    context = models.JSONField(default=dict, blank=True, help_text="Where it started: screen, course, lesson")
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated"]


class MentorMessage(models.Model):
    ROLES = [("user", "Learner"), ("assistant", "Mentor")]

    conversation = models.ForeignKey(Conversation, related_name="messages", on_delete=models.CASCADE)
    role = models.CharField(max_length=10, choices=ROLES)
    text = models.TextField()
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created", "id"]
