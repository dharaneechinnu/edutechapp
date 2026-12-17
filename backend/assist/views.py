"""CMS API for the AI content assistant (area `content`: viewers read, content admins and up ask and decide).

POST  assist/suggest/                      {kind, target: "kind:uid"}  ask the configured AI provider (throttled)
GET   assist/suggestions/?status=&target=  the review queue (default: waiting for review)
POST  assist/suggestions/<id>/accept/      {payload?}  write it (edited when payload is given), marked as AI
POST  assist/suggestions/<id>/reject/      writes nothing

Everything here is off until the `ai_suggestions` flag is switched on.
"""

from django.shortcuts import get_object_or_404
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from cms.views import Staff
from flags.models import FeatureFlag
from learning import refs

from . import schemas, service
from .models import Suggestion

OFF = "AI suggestions are switched off. An admin can turn on the “ai_suggestions” flag under Feature flags."


def enabled() -> bool:
    return FeatureFlag.objects.filter(key="ai_suggestions", enabled=True).exists()


class FlagGate:
    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if not enabled():
            raise PermissionDenied(OFF)


class SuggestIn(serializers.Serializer):
    kind = serializers.ChoiceField(choices=list(service.TASKS))  # what the AI can be asked for; "notify" is proposed by MCP clients only
    target = serializers.CharField()


class SuggestView(FlagGate, Staff, APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "assist"

    def post(self, request):
        d = SuggestIn(data=request.data)
        d.is_valid(raise_exception=True)
        ref = refs.parse(d.validated_data["target"])
        if ref.kind == "path" and d.validated_data["kind"] != "metadata":
            raise ValidationError("For a learning path, ask for subject and tags only.")
        try:
            s = service.suggest(d.validated_data["kind"], ref, request.user)
        except service.SuggestFailed as e:
            raise ValidationError(str(e)) from None
        return Response(service.suggestion_out(s), status=201 if s.status == "pending" else 200)


class SuggestionList(FlagGate, Staff, APIView):
    def get(self, request):
        qs = Suggestion.objects.select_related("requested_by", "decided_by")
        status = request.query_params.get("status", "pending")
        if status != "all":
            qs = qs.filter(status=status)
        if request.query_params.get("target"):
            ref = refs.parse(request.query_params["target"])
            qs = qs.filter(target_kind=ref.kind, target_uid=ref.uid)
        return Response([service.suggestion_out(s) for s in qs[:200]])


class SuggestionDecide(FlagGate, Staff, APIView):
    def post(self, request, pk, action):
        s = get_object_or_404(Suggestion, pk=pk)
        try:
            if action == "accept":
                s = service.accept(s, request.user, request.data.get("payload"))
            else:
                s = service.reject(s, request.user)
        except schemas.Invalid as e:
            raise ValidationError(str(e)) from None
        return Response(service.suggestion_out(s))
