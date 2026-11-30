from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .service import flags_for


class FlagsView(APIView):
    """GET /api/flags/ → {"flags": {"reel_comments": true, ...}}. Works signed in or not."""

    permission_classes = [AllowAny]

    def get(self, request):
        return Response({"flags": flags_for(request)})
