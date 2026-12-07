"""POST /api/cms/uploads/: put a reel video or an image on this server,
without a CDN. Returns a /media/ path the reel,
course or activity can store in its link field."""

import os
import uuid

from django.core.files.storage import default_storage
from rest_framework import parsers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .views import Staff

MB = 1024 * 1024
KINDS = {
    "video": {"exts": {".mp4", ".webm", ".mov", ".m4v"}, "max": 200 * MB, "starts": "video/"},
    "image": {"exts": {".jpg", ".jpeg", ".png", ".webp"}, "max": 8 * MB, "starts": "image/"},
}


class MediaUploadView(Staff, APIView):
    cms_area = "content"
    parser_classes = [parsers.MultiPartParser]

    def post(self, request):
        kind = request.data.get("kind", "video")
        rule = KINDS.get(kind)
        f = request.FILES.get("file")
        if not rule:
            return Response({"kind": ["Use video or image."]}, status=status.HTTP_400_BAD_REQUEST)
        if not f:
            return Response({"file": ["Choose a file."]}, status=status.HTTP_400_BAD_REQUEST)
        ext = os.path.splitext(f.name)[1].lower()
        if ext not in rule["exts"] or not (f.content_type or "").startswith(rule["starts"]):
            allowed = ", ".join(sorted(e.lstrip(".").upper() for e in rule["exts"]))
            return Response({"file": [f"That file type isn't supported. Use {allowed}."]}, status=status.HTTP_400_BAD_REQUEST)
        if f.size > rule["max"]:
            return Response({"file": [f"The file is over {rule['max'] // MB} MB."]}, status=status.HTTP_400_BAD_REQUEST)
        name = default_storage.save(f"uploads/{kind}s/{uuid.uuid4().hex}{ext}", f)
        path = default_storage.url(name)
        return Response({"path": path, "url": request.build_absolute_uri(path), "size": f.size}, status=status.HTTP_201_CREATED)
