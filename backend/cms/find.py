"""What a permanent id belongs to, so a shared CMS link can open the right editor.

GET /api/cms/find/<uuid>/  ->  {"kind": "activity", "type": "video", "id": 4, "uid": "…"}

Only content kinds are looked up: the same area the CMS pages need.
"""

from django.http import Http404
from rest_framework.response import Response
from rest_framework.views import APIView

from bundles.models import CustomBundle
from content.models import Activity, Course, Module, Reel

from .views import Staff

KINDS = [
    ("activity", Activity),
    ("course", Course),
    ("section", Module),
    ("reel", Reel),
    ("custom-bundle", CustomBundle),
]


class FindView(Staff, APIView):
    def get(self, request, uid):
        for kind, model in KINDS:
            row = model.objects.filter(uid=uid).first()
            if row is not None:
                return Response({"kind": kind, "type": getattr(row, "type", None), "id": row.pk, "uid": str(uid)})
        raise Http404("Nothing has that id.")
