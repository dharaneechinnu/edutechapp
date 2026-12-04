from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from ai_providers.client import AIUnavailable
from ai_providers.models import AIProvider

from .models import SCREENS, Conversation, MentorSettings
from .service import reply, used_today


def is_live(s: MentorSettings) -> bool:
    return s.is_enabled and AIProvider.objects.filter(is_enabled=True).exclude(api_key_encrypted="").exists()


class MentorInfo(APIView):
    """GET /api/mentor/ → is the mentor on, its name, greeting, starter questions and where the button shows."""

    permission_classes = [AllowAny]

    def get(self, request):
        s = MentorSettings.get()
        data = {"enabled": is_live(s), "name": s.name, "greeting": s.greeting, "suggestions": s.suggestions, "screens": s.screens or SCREENS,
                "max_chars": s.max_message_chars}
        if request.user.is_authenticated:
            data["remaining_today"] = max(0, s.daily_limit - used_today(request.user))
        return Response(data)


class Burst(UserRateThrottle):
    """Stops rapid-fire sending; the daily limit is separate. Its own scope, so other API calls don't count."""

    scope = "mentor_burst"
    rate = "12/min"


class ContextIn(serializers.Serializer):
    screen = serializers.CharField(max_length=30, required=False, allow_blank=True)
    course = serializers.CharField(max_length=40, required=False, allow_blank=True)
    lesson = serializers.CharField(max_length=120, required=False, allow_blank=True)
    note = serializers.CharField(max_length=40, required=False, allow_blank=True)
    video = serializers.CharField(max_length=40, required=False, allow_blank=True)
    exercise = serializers.CharField(max_length=40, required=False, allow_blank=True)


class ChatIn(serializers.Serializer):
    message = serializers.CharField(max_length=8000, trim_whitespace=True)
    conversation = serializers.IntegerField(required=False, allow_null=True)
    context = ContextIn(required=False)


def convo_out(c: Conversation, with_messages=False) -> dict:
    out = {"id": c.id, "title": c.title or "New chat", "context": c.context, "updated": c.updated}
    if with_messages:
        out["messages"] = [{"id": m.id, "role": m.role, "text": m.text, "created": m.created} for m in c.messages.all()]
    return out


class Chat(APIView):
    """POST /api/mentor/chat/ {message, conversation?, context?} → the mentor's answer."""

    permission_classes = [IsAuthenticated]
    throttle_classes = [Burst]

    def post(self, request):
        s = MentorSettings.get()
        if not is_live(s):
            return Response({"detail": f"{s.name} is resting right now. Try again later."}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        body = ChatIn(data=request.data)
        body.is_valid(raise_exception=True)
        d = body.validated_data
        text = d["message"]
        if len(text) > s.max_message_chars:
            return Response({"detail": f"Keep it under {s.max_message_chars} characters."}, status=status.HTTP_400_BAD_REQUEST)
        left = s.daily_limit - used_today(request.user)
        if left <= 0:
            return Response({"detail": f"That's all {s.daily_limit} questions for today. Come back tomorrow!", "remaining_today": 0}, status=status.HTTP_429_TOO_MANY_REQUESTS)
        if d.get("conversation"):
            convo = get_object_or_404(Conversation, pk=d["conversation"], user=request.user)
        else:
            ctx = {k: v for k, v in (d.get("context") or {}).items() if v}
            convo = Conversation.objects.create(user=request.user, context=ctx)
        try:
            answer = reply(request.user, convo, text)
        except AIUnavailable:
            return Response({"detail": f"{s.name} can't answer right now. Please try again in a minute.", "conversation": convo.id}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        return Response({
            "conversation": convo.id,
            "message": {"id": answer.id, "role": "assistant", "text": answer.text, "created": answer.created},
            "remaining_today": max(0, left - 1),
        })


class Conversations(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response({"conversations": [convo_out(c) for c in Conversation.objects.filter(user=request.user)[:30]]})


class ConversationDetail(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        c = get_object_or_404(Conversation.objects.prefetch_related("messages"), pk=pk, user=request.user)
        return Response(convo_out(c, with_messages=True))

    def delete(self, request, pk):
        get_object_or_404(Conversation, pk=pk, user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
