"""CMS API: certificate designs, the rule per course (auto / manual release), and the review queue."""

import json
import re

from django.db.models import Count, ProtectedError, Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from PIL import Image, UnidentifiedImageError
from rest_framework import parsers, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from cms.serializers import SlugRef
from cms.views import Pages, Staff
from config.parsers import ObjectJSONParser
from content.models import Course

from . import render
from .models import FIELDS, Certificate, CertificateDesign, CourseCertificate
from .service import backfill, issue, verify_url, waiting_count

SAMPLE = {"name": "Priya Raman", "course": "C++ & DSA Foundations", "date": "2 December 2026", "code": "CM-7K3D-9QX2", "hours": "3h 20m", "verify": "curiomate.app/c/CM-7K3D-9QX2"}
MAX_UPLOAD = 15 * 1024 * 1024
HEX = re.compile(r"^#[0-9a-fA-F]{6}$")


def check_layout(layout):
    if not isinstance(layout, list) or not layout:
        raise serializers.ValidationError("Place at least the learner name on the design.")
    out, seen = [], set()
    for f in layout:
        if not isinstance(f, dict) or f.get("key") not in FIELDS:
            raise serializers.ValidationError(f"Unknown field. Use: {', '.join(FIELDS)}.")
        if f["key"] in seen:
            raise serializers.ValidationError(f"{FIELDS[f['key']]} is placed twice.")
        seen.add(f["key"])
        try:
            x, y, size = float(f.get("x", 50)), float(f.get("y", 50)), float(f.get("size", 3))
        except (TypeError, ValueError):
            raise serializers.ValidationError("Positions and sizes must be numbers.") from None
        if not (0 <= x <= 100 and 0 <= y <= 100 and 0.5 <= size <= 15):
            raise serializers.ValidationError(f"{FIELDS[f['key']]}: position 0–100 %, size 0.5–15 %.")
        color = str(f.get("color", "#101828"))
        if not HEX.match(color):
            raise serializers.ValidationError(f"{FIELDS[f['key']]}: colour must look like #1A2B3C.")
        out.append({
            "key": f["key"], "x": round(x, 2), "y": round(y, 2), "size": round(size, 2), "color": color,
            "align": f.get("align") if f.get("align") in ("left", "center", "right") else "center",
            "font": f.get("font") if f.get("font") in ("sans", "serif") else "sans",
            "bold": bool(f.get("bold")),
        })
    if "name" not in seen:
        raise serializers.ValidationError("The learner name must be on the design.")
    return out


class DesignCms(serializers.ModelSerializer):
    courses = serializers.SerializerMethodField()

    class Meta:
        model = CertificateDesign
        fields = ["id", "name", "background", "width", "height", "layout", "courses", "updated"]
        read_only_fields = ["width", "height", "updated"]

    def get_courses(self, d):
        return [r.course.title for r in d.courses.select_related("course")]

    def to_internal_value(self, data):
        if hasattr(data, "getlist"):  # multipart (with the image): layout arrives as JSON text
            data = {k: data.get(k) for k in data.keys()}
            if isinstance(data.get("layout"), str):
                try:
                    data["layout"] = json.loads(data["layout"] or "[]")
                except ValueError:
                    raise serializers.ValidationError({"layout": "Not valid JSON."}) from None
        return super().to_internal_value(data)

    def validate_layout(self, v):
        return check_layout(v)

    def validate_background(self, f):
        if f.size > MAX_UPLOAD:
            raise serializers.ValidationError("Use an image under 15 MB.")
        try:
            img = Image.open(f)
            img.verify()
        except (UnidentifiedImageError, OSError):
            raise serializers.ValidationError("Use a PNG, JPG or WebP image.") from None
        if img.format not in ("PNG", "JPEG", "WEBP"):
            raise serializers.ValidationError("Use a PNG, JPG or WebP image.")
        if max(img.size) < 1000:
            raise serializers.ValidationError(f"The image is {img.size[0]}×{img.size[1]}. Use at least 1000 px wide so it prints sharp (A4 landscape: 3508×2480).")
        f.seek(0)
        self._size = img.size
        return f

    def save(self, **kw):
        if getattr(self, "_size", None):
            kw["width"], kw["height"] = self._size
        return super().save(**kw)


class DesignViewSet(Staff, viewsets.ModelViewSet):
    cms_area = "content"
    serializer_class = DesignCms
    parser_classes = [parsers.MultiPartParser, parsers.FormParser, ObjectJSONParser]
    pagination_class = None
    queryset = CertificateDesign.objects.all()

    def perform_create(self, serializer):
        serializer.save(updated_by=self.request.user)

    def perform_update(self, serializer):
        serializer.save(updated_by=self.request.user)

    def destroy(self, request, *args, **kwargs):
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response({"detail": "Courses use this design. Pick another design for them first."}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=["post"])
    def preview(self, request, pk=None):
        """The design exactly as learners get it, with sample text. Send `layout` to try one before saving."""
        design = self.get_object()
        layout = check_layout(request.data["layout"]) if request.data.get("layout") else design.layout
        values = {**SAMPLE, **{k: str(v)[:80] for k, v in (request.data.get("sample") or {}).items() if k in FIELDS}}
        with design.background.open("rb") as bg:
            img = render.render(bg, layout, values)
        img.thumbnail((1600, 1600))
        return HttpResponse(render.to_png(img), content_type="image/png")


class RuleCms(serializers.ModelSerializer):
    course = SlugRef(Course)
    course_title = serializers.CharField(source="course.title", read_only=True)
    design_name = serializers.CharField(source="design.name", read_only=True)
    stats = serializers.SerializerMethodField()

    class Meta:
        model = CourseCertificate
        fields = ["id", "course", "course_title", "design", "design_name", "mode", "requires_project", "project_brief", "is_active", "stats", "updated"]
        read_only_fields = ["updated"]

    def get_stats(self, r):
        counts = dict(Certificate.objects.filter(course=r.course).values_list("status").annotate(n=Count("id")))
        return {**{k: counts.get(k, 0) for k, _ in Certificate.STATUS}, "finished_without": waiting_count(r)}

    def validate(self, d):
        mode = d.get("mode", getattr(self.instance, "mode", "auto"))
        if mode == "auto":
            d["requires_project"] = False
        needs = d.get("requires_project", getattr(self.instance, "requires_project", False))
        if needs and not (d.get("project_brief", getattr(self.instance, "project_brief", "")) or "").strip():
            raise serializers.ValidationError({"project_brief": "Tell learners what project to build and submit."})
        return d


class RuleViewSet(Staff, viewsets.ModelViewSet):
    cms_area = "content"
    serializer_class = RuleCms
    pagination_class = None
    queryset = CourseCertificate.objects.select_related("course", "design")

    def perform_create(self, serializer):
        serializer.save(updated_by=self.request.user)

    def perform_update(self, serializer):
        serializer.save(updated_by=self.request.user)

    @action(detail=True, methods=["post"])
    def backfill(self, request, pk=None):
        """Give it to learners who finished before this rule existed."""
        rule = self.get_object()
        if not rule.is_active:
            return Response({"detail": "Turn the certificate on first."}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"made": backfill(rule)})


def masked(phone: str) -> str:
    return f"•••• {phone[-4:]}" if phone else ""


class CertificateCms(serializers.ModelSerializer):
    learner = serializers.SerializerMethodField()
    course = serializers.CharField(source="course.slug", read_only=True)
    course_name = serializers.CharField(source="course.title", read_only=True)
    mode = serializers.SerializerMethodField()
    image = serializers.SerializerMethodField()
    pdf = serializers.SerializerMethodField()
    verify_url = serializers.SerializerMethodField()

    class Meta:
        model = Certificate
        fields = [
            "id", "code", "status", "learner", "course", "course_name", "mode", "learner_name", "project_url", "project_note",
            "review_note", "completed_at", "submitted_at", "issued_at", "image", "pdf", "verify_url",
        ]

    def get_learner(self, c):
        return {"name": c.user.name or "No name yet", "phone": masked(c.user.phone)}

    def get_mode(self, c):
        rule = getattr(c.course, "certificate_rule", None)
        return rule.mode if rule else None

    def _url(self, f):
        return self.context["request"].build_absolute_uri(f.url) if f else None

    def get_image(self, c):
        return self._url(c.image) if c.status == "issued" else None

    def get_pdf(self, c):
        return self._url(c.pdf) if c.status == "issued" else None

    def get_verify_url(self, c):
        return verify_url(c.code, self.context["request"]) if c.status == "issued" else None


class NoteIn(serializers.Serializer):
    note = serializers.CharField(max_length=1000, trim_whitespace=True)


class CertificateViewSet(Staff, viewsets.ReadOnlyModelViewSet):
    """The review queue and every certificate. Approve / send back / revoke."""

    cms_area = "content"
    serializer_class = CertificateCms
    pagination_class = Pages

    def get_queryset(self):
        qs = Certificate.objects.select_related("user", "course", "course__certificate_rule")
        p = self.request.query_params
        if p.get("status"):
            qs = qs.filter(status__in=p["status"].split(","))
        if p.get("course"):
            qs = qs.filter(course__slug=p["course"])
        if p.get("q"):
            q = p["q"].strip()
            qs = qs.filter(Q(user__name__icontains=q) | Q(code__iexact=q) | Q(user__phone__endswith=q[-4:] if q.isdigit() else "\0"))
        return qs.order_by("submitted_at" if p.get("status") == "pending" else "-updated")

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        cert = self.get_object()
        if cert.status not in ("pending", "awaiting_project", "rejected", "revoked"):
            return Response({"detail": "Already issued."}, status=status.HTTP_400_BAD_REQUEST)
        if not CourseCertificate.objects.filter(course=cert.course).exists():
            return Response({"detail": "This course has no certificate design any more."}, status=status.HTTP_400_BAD_REQUEST)
        issue(cert, by=request.user)
        return Response(CertificateCms(cert, context={"request": request}).data)

    def _close(self, request, to, allowed):
        cert = self.get_object()
        if cert.status not in allowed:
            return Response({"detail": f"Can't do that while it's {cert.get_status_display().lower()}."}, status=status.HTTP_400_BAD_REQUEST)
        s = NoteIn(data=request.data)
        s.is_valid(raise_exception=True)
        cert.status, cert.review_note, cert.reviewed_by = to, s.validated_data["note"], request.user
        cert.save()
        return Response(CertificateCms(cert, context={"request": request}).data)

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        """Send it back with a note (e.g. what to fix in the project). The learner can submit again."""
        return self._close(request, "rejected", ("pending", "awaiting_project"))

    @action(detail=True, methods=["post"])
    def revoke(self, request, pk=None):
        """Take back an issued certificate. Its verify page then says it was revoked."""
        return self._close(request, "revoked", ("issued",))
