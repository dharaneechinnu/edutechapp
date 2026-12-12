"""CMS: upload or write an interactive activity's files. Content admins and up."""


from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import parsers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from cms.views import Staff
from config.parsers import ObjectJSONParser
from content.models import ExerciseSet

from . import builder
from .links import bundle_info
from .models import ActivityBundle


class BundleView(Staff, APIView):
    """
    GET   → the bundle (and its HTML/CSS/JS when it was written in the CMS). ?download=1 → .zip
    POST  → replace it with one of:
            multipart `zip`                     a .zip with index.html at the top
            multipart `files` + `paths`         loose files or a picked folder (paths keep sub-folders)
            JSON {html, css, js}                code written in the CMS
    """

    cms_area = "content"
    parser_classes = [parsers.MultiPartParser, parsers.FormParser, ObjectJSONParser]

    def get(self, request, pk):
        ex = get_object_or_404(ExerciseSet, pk=pk)
        bundle = ActivityBundle.objects.filter(exercise=ex).first()
        if bundle and request.query_params.get("download"):
            r = HttpResponse(builder.zip_of(bundle), content_type="application/zip")
            r["Content-Disposition"] = f'attachment; filename="{ex.slug}-v{bundle.version}.zip"'
            return r
        code = bundle.code if bundle and bundle.source == "code" else None
        return Response({"bundle": bundle_info(bundle, request), "code": code})

    def post(self, request, pk):
        ex = get_object_or_404(ExerciseSet, pk=pk)
        if ex.type != "web":
            return Response({"detail": "Only Interactive activities have files."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            if "zip" in request.FILES:
                built = builder.Built(builder.from_zip(request.FILES["zip"]), "upload", {})
            elif request.FILES.getlist("files"):
                paths = request.data.getlist("paths") if hasattr(request.data, "getlist") else []
                built = builder.Built(builder.from_files(request.FILES.getlist("files"), paths), "upload", {})
            elif "html" in request.data:
                code = {k: str(request.data.get(k) or "") for k in ("html", "css", "js")}
                built = builder.Built(builder.from_code(**code), "code", code)
            else:
                return Response({"detail": "Send a .zip, some files, or HTML."}, status=status.HTTP_400_BAD_REQUEST)
            bundle = builder.publish(ex, built, request.user)
        except builder.BundleError as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"bundle": bundle_info(bundle, request), "code": bundle.code if bundle.source == "code" else None}, status=status.HTTP_201_CREATED)


