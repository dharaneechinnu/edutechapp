"""
CMS: the custom bundle catalog (reusable templates with a manifest.json).
Content admins and up can change it; other content roles can read it.

    GET    /cms/custom-bundles/                the catalog
    POST   /cms/custom-bundles/                upload a new bundle (multipart `zip`, or `files` + `paths`)
    POST   /cms/custom-bundles/check/          check an upload without saving; returns errors, warnings, info
    GET    /cms/custom-bundles/<id>/           one bundle. ?download=1 → .zip of its files
    PATCH  /cms/custom-bundles/<id>/           its shared text: {"text": {"en": {...}, "ta": {...}}}
    DELETE /cms/custom-bundles/<id>/           refused while an activity uses it
    POST   /cms/custom-bundles/<id>/upload/    a new version (the manifest's version must go up)
"""

import io
import zipfile

from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.db import transaction
from django.db.models import Count
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import parsers, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from cms.views import Staff

from . import builder
from .manifest import Checked, check_bundle, parse_semver
from .models import CustomBundle, new_key
from .scoring import scoring_of

MAX_TEXT = 4000


def custom_url(bundle: CustomBundle, request=None) -> str:
    from .links import base_url

    return f"{base_url(request)}/api/bundles/{bundle.key}/{bundle.entry}"


def clean_text(value, field="text") -> dict:
    """{language: {key: text}} with short string values; anything else is a 400."""
    if value in (None, ""):
        return {}
    if not isinstance(value, dict):
        raise serializers.ValidationError({field: "Send text as {language: {key: value}}."})
    out = {}
    for lang, entries in value.items():
        if not isinstance(lang, str) or not lang or len(lang) > 10 or not isinstance(entries, dict):
            raise serializers.ValidationError({field: "Send text as {language: {key: value}}."})
        kept = {}
        for k, v in entries.items():
            if not isinstance(k, str) or not k or len(k) > 100 or not isinstance(v, str) or len(v) > MAX_TEXT:
                raise serializers.ValidationError({field: f"Text '{str(k)[:40]}' must be words, up to {MAX_TEXT} characters."})
            if v.strip():
                kept[k] = v
        if kept:
            out[lang] = kept
    return out


def read_upload(request) -> dict[str, bytes]:
    if "zip" in request.FILES:
        return builder.from_zip(request.FILES["zip"])
    uploads = request.FILES.getlist("files")
    if uploads:
        paths = request.data.getlist("paths") if hasattr(request.data, "getlist") else []
        return builder.from_files(uploads, paths)
    raise builder.BundleError("Send a .zip or the bundle's files.")


@transaction.atomic
def publish(checked: Checked, user, bundle: CustomBundle | None = None) -> CustomBundle:
    """Write the files under a fresh key, then point the bundle at them and remove the old version's files."""
    m, files = checked.manifest, checked.files
    key = new_key()
    written = [default_storage.save(f"bundles/{key}/{path}", ContentFile(data)) for path, data in files.items()]
    entry = m.get("entry") or "index.html"
    listing = sorted(({"path": p, "size": len(b)} for p, b in files.items()), key=lambda x: (x["path"] != entry, x["path"]))
    fields = dict(
        name=str(m["name"])[:200],
        description=str(m.get("description") or "")[:2000],
        manifest_id=m["id"],
        version=m["version"],
        manifest=m,
        key=key,
        files=listing,
        size=sum(len(b) for b in files.values()),
        updated_by=user,
    )
    try:
        if bundle is None:
            return CustomBundle.objects.create(**fields)
        old_paths = [bundle.storage_path(f["path"]) for f in bundle.files]
        for k, v in fields.items():
            setattr(bundle, k, v)
        bundle.save()
        transaction.on_commit(lambda: [default_storage.delete(p) for p in old_paths if default_storage.exists(p)])
        return bundle
    except Exception:
        # The files were written before the row; don't leave them with nothing pointing at them.
        for path in written:
            default_storage.delete(path)
        raise


def info(bundle: CustomBundle, request=None, full=False) -> dict:
    used = getattr(bundle, "n_activities", None)
    data = {
        "id": bundle.id,
        "uid": str(bundle.uid),
        "name": bundle.name,
        "description": bundle.description,
        "manifest_id": bundle.manifest_id,
        "version": bundle.version,
        "tags": [t for t in (bundle.manifest or {}).get("tags") or [] if isinstance(t, str)],
        "scoring": scoring_of(bundle),
        "url": custom_url(bundle, request),
        "files": len(bundle.files),
        "size": bundle.size,
        "activity_count": used if used is not None else bundle.activities.count(),
        "updated": bundle.updated,
        "updated_by_name": getattr(bundle.updated_by, "name", None),
    }
    if full:
        data.update(
            manifest=bundle.manifest,
            text=bundle.text,
            paths=[f["path"] for f in bundle.files[:60]],
            linked_activities=[{"id": a.exercise_id, "title": a.exercise.title} for a in bundle.activities.select_related("exercise")[:50]],
        )
    return data


class _Base(Staff, APIView):
    cms_area = "content"
    parser_classes = [parsers.JSONParser, parsers.MultiPartParser, parsers.FormParser]


class CustomBundleList(_Base):
    def get(self, request):
        qs = CustomBundle.objects.select_related("updated_by").annotate(n_activities=Count("activities"))
        return Response([info(b, request) for b in qs])

    def post(self, request):
        try:
            checked = check_bundle(read_upload(request))
        except builder.BundleError as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        if not checked.valid:
            return Response({"detail": checked.errors[0]["message"], **checked.report()}, status=status.HTTP_400_BAD_REQUEST)
        existing = CustomBundle.objects.filter(manifest_id=checked.manifest["id"]).first()
        if existing:
            return Response(
                {"detail": f"A bundle with the id '{existing.manifest_id}' is already in the catalog ({existing.name} v{existing.version}). Open it and upload a new version there."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        bundle = publish(checked, request.user)
        return Response({**info(bundle, request, full=True), "warnings": checked.warnings, "info": checked.info}, status=status.HTTP_201_CREATED)


class CustomBundleCheck(_Base):
    """Check an upload without saving it, so the CMS can show what's wrong before anything is written."""

    def post(self, request):
        try:
            checked = check_bundle(read_upload(request))
        except builder.BundleError as e:
            return Response({"valid": False, "errors": [{"code": "B0", "message": str(e)}], "warnings": [], "info": [], "manifest": None})
        report = checked.report()
        existing = CustomBundle.objects.filter(manifest_id=(checked.manifest or {}).get("id") or "").first()
        report["existing"] = {"id": existing.id, "name": existing.name, "version": existing.version} if existing else None
        return Response(report)


class CustomBundleDetail(_Base):
    def get_bundle(self, pk):
        return get_object_or_404(CustomBundle.objects.select_related("updated_by"), pk=pk)

    def get(self, request, pk):
        bundle = self.get_bundle(pk)
        if request.query_params.get("download"):
            buf = io.BytesIO()
            with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
                for f in bundle.files:
                    with default_storage.open(bundle.storage_path(f["path"])) as src:
                        z.writestr(f["path"], src.read())
            r = HttpResponse(buf.getvalue(), content_type="application/zip")
            r["Content-Disposition"] = f'attachment; filename="{bundle.manifest_id}-v{bundle.version}.zip"'
            return r
        return Response(info(bundle, request, full=True))

    def patch(self, request, pk):
        bundle = self.get_bundle(pk)
        if "text" in request.data:
            bundle.text = clean_text(request.data.get("text"))
        bundle.updated_by = request.user
        bundle.save(update_fields=["text", "updated", "updated_by"])
        return Response(info(bundle, request, full=True))

    def delete(self, request, pk):
        bundle = self.get_bundle(pk)
        used = bundle.activities.count()
        if used:
            noun = "activity" if used == 1 else "activities"
            return Response(
                {"detail": f"{used} {noun} use this bundle. Change or delete them first."},
                status=status.HTTP_409_CONFLICT,
            )
        paths = [bundle.storage_path(f["path"]) for f in bundle.files]
        bundle.delete()
        for p in paths:
            if default_storage.exists(p):
                default_storage.delete(p)
        return Response(status=status.HTTP_204_NO_CONTENT)


class CustomBundleUpload(_Base):
    """A new version of a bundle in the catalog. Every activity using it moves to the new version."""

    def post(self, request, pk):
        bundle = get_object_or_404(CustomBundle, pk=pk)
        try:
            checked = check_bundle(read_upload(request))
        except builder.BundleError as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        if not checked.valid:
            return Response({"detail": checked.errors[0]["message"], **checked.report()}, status=status.HTTP_400_BAD_REQUEST)
        m = checked.manifest
        if m["id"] != bundle.manifest_id:
            return Response(
                {"detail": f"This upload's id is '{m['id']}', but this bundle is '{bundle.manifest_id}'. Upload it as a new bundle instead."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        new, current = parse_semver(m["version"]), parse_semver(bundle.version)
        if current and new and new <= current:
            return Response(
                {"detail": f"The new version ({m['version']}) must be higher than the current one ({bundle.version}). Raise the version in manifest.json and upload again."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        bundle = publish(checked, request.user, bundle)
        return Response({**info(bundle, request, full=True), "warnings": checked.warnings, "info": checked.info})
