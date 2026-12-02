from django.shortcuts import get_object_or_404, render
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Certificate, CourseCertificate
from .service import verify_url


def file_url(request, f):
    return request.build_absolute_uri(f.url) if f else None


def mine(cert: Certificate, request) -> dict:
    rule = CourseCertificate.objects.filter(course=cert.course).first()
    issued = cert.status == "issued"
    return {
        "id": cert.id,
        "course": cert.course.slug,
        "course_title": cert.course_title or cert.course.title,
        "status": cert.status,
        "code": cert.code if issued else None,
        "image": file_url(request, cert.image) if issued else None,
        "pdf": file_url(request, cert.pdf) if issued else None,
        "verify_url": verify_url(cert.code, request) if issued else None,
        "issued_at": cert.issued_at if issued else None,
        "project_brief": rule.project_brief if rule else "",
        "project_url": cert.project_url,
        "project_note": cert.project_note,
        "review_note": cert.review_note if cert.status in ("rejected", "revoked") else "",
        "completed_at": cert.completed_at,
    }


class MyCertificates(APIView):
    """GET /api/certificates/ → this learner's certificates and their status."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        certs = Certificate.objects.filter(user=request.user).select_related("course")
        return Response({"certificates": [mine(c, request) for c in certs]})


class ProjectIn(serializers.Serializer):
    url = serializers.URLField(max_length=300)
    note = serializers.CharField(max_length=1000, required=False, allow_blank=True, default="")

    def validate_url(self, v):
        if not v.lower().startswith(("https://", "http://")):
            raise serializers.ValidationError("Use a web link, e.g. https://github.com/you/project")
        return v


class SubmitProject(APIView):
    """POST /api/certificates/<id>/project/ {url, note} → sends the project to the team for review."""

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        cert = get_object_or_404(Certificate.objects.select_related("course"), pk=pk, user=request.user)
        if cert.status not in ("awaiting_project", "rejected", "pending"):
            return Response({"detail": "This certificate isn't waiting for a project."}, status=status.HTTP_400_BAD_REQUEST)
        s = ProjectIn(data=request.data)
        s.is_valid(raise_exception=True)
        cert.project_url = s.validated_data["url"]
        cert.project_note = s.validated_data["note"]
        cert.status = "pending"
        cert.submitted_at = timezone.now()
        cert.save()
        return Response(mine(cert, request))


def public(cert: Certificate, request) -> dict:
    return {
        "valid": cert.status == "issued",
        "status": cert.status,
        "code": cert.code,
        "name": cert.learner_name,
        "course": cert.course_title,
        "issued_at": cert.issued_at,
        "image": file_url(request, cert.image) if cert.status == "issued" else None,
    }


class Verify(APIView):
    """GET /api/certificates/verify/<code>/ → is this certificate real? Anyone can check."""

    permission_classes = [AllowAny]

    def get(self, request, code):
        cert = Certificate.objects.filter(code=code.upper(), status__in=["issued", "revoked"]).first()
        if not cert:
            return Response({"valid": False, "detail": "No certificate with this ID."}, status=status.HTTP_404_NOT_FOUND)
        return Response(public(cert, request))


def verify_page(request, code):
    """/c/<code>: the page a learner shares on LinkedIn or a CV."""
    cert = Certificate.objects.filter(code=code.upper(), status__in=["issued", "revoked"]).first()
    ctx = {"cert": public(cert, request) if cert else None, "code": code.upper(), "url": request.build_absolute_uri()}
    return render(request, "certificates/verify.html", ctx, status=200 if cert else 404)
