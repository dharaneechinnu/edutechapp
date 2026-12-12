"""Issuing certificates: when a course is finished, by the team, or to learners who finished before a rule existed."""

import logging

from django.conf import settings
from django.core.files.base import ContentFile
from django.db import transaction
from django.utils import timezone
from django.utils.formats import date_format

from content.models import Lesson
from engagement.models import LessonDone

from . import render
from .models import Certificate, CourseCertificate

log = logging.getLogger(__name__)


def verify_url(code: str, request=None) -> str:
    """The certificate's page on the verify portal (portal/), which anyone can open."""
    return f"{settings.PUBLIC_SITE_URL.rstrip('/')}/c/{code}"


def finished(user, course) -> bool:
    total = Lesson.objects.filter(module__courses=course).count()
    return total > 0 and LessonDone.objects.filter(user=user, lesson__module__courses=course).count() >= total


def values_for(cert: Certificate) -> dict[str, str]:
    course = cert.course
    return {
        "name": cert.learner_name,
        "course": cert.course_title,
        "date": date_format(cert.issued_at or timezone.now(), "j F Y"),
        "code": cert.code,
        "hours": course.hours or "",
        "verify": verify_url(cert.code).split("://", 1)[-1],
    }


def draw(cert: Certificate):
    """Render the PNG and PDF from the course's design and save them on the certificate."""
    design = cert.design
    with design.background.open("rb") as bg:
        img = render.render(bg, design.layout, values_for(cert))
    for f in (cert.image, cert.pdf):
        if f:
            f.delete(save=False)
    cert.image.save(f"{cert.code}.png", ContentFile(render.to_png(img)), save=False)
    cert.pdf.save(f"{cert.code}.pdf", ContentFile(render.to_pdf(img)), save=False)


@transaction.atomic
def issue(cert: Certificate, by=None) -> Certificate:
    rule = CourseCertificate.objects.select_related("design").get(course=cert.course)
    cert.design = rule.design
    cert.learner_name = (cert.user.name or "").strip() or "Curiomate learner"
    cert.course_title = cert.course.title
    cert.issued_at = timezone.now()
    cert.status = "issued"
    cert.reviewed_by = by
    cert.review_note = ""
    draw(cert)
    cert.save()
    return cert


def course_progress(user, course):
    """Called whenever a lesson is done. Starts the certificate once every lesson in the course is done."""
    rule = CourseCertificate.objects.filter(course=course, is_active=True).first()
    if not rule or Certificate.objects.filter(user=user, course=course).exists() or not finished(user, course):
        return None
    if rule.mode == "auto":
        status = "issued"
    else:
        status = "awaiting_project" if rule.requires_project else "pending"
    cert = Certificate.objects.create(user=user, course=course, status="pending" if status == "issued" else status, design=rule.design)
    return issue(cert) if status == "issued" else cert


def backfill(rule: CourseCertificate) -> int:
    """Give the certificate to learners who finished the course before the rule existed (or was turned on)."""
    total = Lesson.objects.filter(module__courses=rule.course).count()
    if not total:
        return 0
    from django.db.models import Count

    done = (
        LessonDone.objects.filter(lesson__module__courses=rule.course).values("user").annotate(n=Count("lesson", distinct=True)).filter(n__gte=total)
    )
    have = set(Certificate.objects.filter(course=rule.course).values_list("user_id", flat=True))
    from accounts.models import User

    made = 0
    for user in User.objects.filter(id__in=[d["user"] for d in done]).exclude(id__in=have):
        try:
            if course_progress(user, rule.course):
                made += 1
        except Exception:  # one bad render shouldn't stop the rest
            log.exception("certificate backfill failed for user %s", user.id)
    return made


def waiting_count(rule: CourseCertificate) -> int:
    """Learners who finished but have no certificate yet (e.g. the rule was added later)."""
    total = Lesson.objects.filter(module__courses=rule.course).count()
    if not total:
        return 0
    from django.db.models import Count

    done = LessonDone.objects.filter(lesson__module__courses=rule.course).values("user").annotate(n=Count("lesson", distinct=True)).filter(n__gte=total)
    have = Certificate.objects.filter(course=rule.course).values_list("user_id", flat=True)
    return done.exclude(user__in=have).count()
