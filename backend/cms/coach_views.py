"""POST /api/cms/coach/check/ {type, draft, uid?}: advice for a form before it is saved (cms/coach.py).

Off until an admin switches on the `form_coach` flag: then it answers {"enabled": false} and the CMS shows nothing.
"""

import uuid

from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from flags.models import FeatureFlag

from . import coach
from .views import Staff


def enabled() -> bool:
    return FeatureFlag.objects.filter(key="form_coach", enabled=True).exists()


class CheckIn(serializers.Serializer):
    type = serializers.ChoiceField(choices=coach.FORMS)
    draft = serializers.DictField()
    uid = serializers.UUIDField(required=False, allow_null=True)


class CoachCheckView(Staff, APIView):
    post_is_read = True  # it only reads; the form travels in the body because it can be long

    def post(self, request):
        if not enabled():
            return Response({"enabled": False})
        data = CheckIn(data=request.data)
        data.is_valid(raise_exception=True)
        uid = data.validated_data.get("uid")
        return Response({"enabled": True, **coach.check(data.validated_data["type"], data.validated_data["draft"], uid)})


class NudgesView(Staff, APIView):
    """GET /api/cms/nudges/: suggestions for the content team (cms/nudges.py). Same flag as the form coach."""

    def get(self, request):
        from . import nudges

        if not enabled():
            return Response({"enabled": False})
        return Response({"enabled": True, "nudges": nudges.staff_nudges()})
