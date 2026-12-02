from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle, UserRateThrottle
from rest_framework.views import APIView

from .models import Message, MessageEvent
from .service import messages_for, record


class MessagesView(APIView):
    """GET /api/messages/ → {"messages": [...]}. Also sent inside /api/bootstrap/."""

    permission_classes = [AllowAny]

    def get(self, request):
        return Response({"messages": messages_for(request)})


class MessageEventView(APIView):
    """POST /api/messages/<id>/events/ {kind: shown|clicked|dismissed}. Feeds CMS stats and 'once per person'."""

    permission_classes = [AllowAny]
    throttle_classes = [AnonRateThrottle, UserRateThrottle]

    def post(self, request, pk):
        message = get_object_or_404(Message, pk=pk)
        kind = request.data.get("kind")
        if kind not in dict(MessageEvent.KINDS):
            return Response({"kind": ["Use shown, clicked or dismissed."]}, status=status.HTTP_400_BAD_REQUEST)
        record(request, message, kind)
        return Response({"ok": True})
