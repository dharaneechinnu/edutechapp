"""What deleting an item would do, asked before the CMS shows its delete dialog.

GET /api/cms/usage/<kind>/<pk>/  ->  {"name": ..., "blocked": bool, "lines": ["…", …]}

`blocked` is true when the database would refuse the delete (a section still uses the activity, a cohort still uses
the course, an activity still uses the bundle). `lines` say, in plain words, what goes with it or what is in the way.
The delete itself is still checked by the database and answered with 409 if something changed in between.
"""

from django.db.models import Count
from django.shortcuts import get_object_or_404
from rest_framework.response import Response
from rest_framework.views import APIView

from bundles.models import CustomBundle
from cohorts.models import Cohort
from content.models import Activity, Course, Module, Notification, Reel
from engagement.models import LessonDone
from messaging.models import Message

from .views import Staff


def _links(kind, uid) -> list[str]:
    """Connections (learning/) to or from the item go with it."""
    from learning.signals import links_of

    n = links_of(kind, uid).count()
    return [f"{_n(n, 'connection')} to or from it {'is' if n == 1 else 'are'} removed too."] if n else []


def _n(count: int, one: str, many: str | None = None) -> str:
    return f"{count} {one if count == 1 else (many or one + 's')}"


def _names(titles: list[str], limit: int = 3) -> str:
    shown = ", ".join(titles[:limit])
    return f"{shown} and {len(titles) - limit} more" if len(titles) > limit else shown


def _placed(items) -> list[str]:
    """section “Loops” (C++ Foundations), for each section that uses an activity."""
    out = []
    for item in items.select_related("module").prefetch_related("module__courses")[:4]:
        courses = ", ".join(c.title for c in item.module.courses.all()) or "no course yet"
        out.append(f"section “{item.module.title}” ({courses})")
    return out


def course(pk):
    c = get_object_or_404(Course, pk=pk)
    lines, blocked = [], False
    cohorts = list(c.cohorts.values_list("name", flat=True))
    if cohorts:
        blocked = True
        lines.append(f"Used by {_n(len(cohorts), 'cohort')}: {_names(cohorts)}. Move or delete those first.")
    sections = c.course_sections.count()
    if sections:
        lines.append(f"{_n(sections, 'section')} come out of it. They stay in your library for other courses.")
    reels = c.reels.count()
    if reels:
        lines.append(f"{_n(reels, 'reel')} linked to it are deleted too.")
    learners = LessonDone.objects.filter(lesson__module__courses=c).values("user").distinct().count()
    if learners:
        lines.append(f"{_n(learners, 'learner')} lose their progress in it.")
    return c.title, blocked, lines + _links("course", c.uid)


def section(pk):
    m = get_object_or_404(Module, pk=pk)
    used = [p.course.title for p in m.module_courses.select_related("course")]
    if used:
        return m.title, True, [f"Used by {_names(used)}. Take it out of those courses first."]
    items = m.items.count()
    return m.title, False, [f"It comes out with its list of {_n(items, 'activity', 'activities')}. The activities stay in your library."] if items else []


def activity(pk):
    a = get_object_or_404(Activity, pk=pk)
    placed = a.placements.all()
    if placed.exists():
        return a.title, True, [f"Placed in {'; '.join(_placed(placed))}{'; …' if placed.count() > 4 else ''}. Take it out of those sections first."]
    lines = []
    tried = a.attempts.values("user").distinct().count()
    if tried:
        lines.append(f"Results from {_n(tried, 'learner')} who tried it are deleted.")
    return a.title, False, lines + _links("activity", a.uid)


def reel(pk):
    r = get_object_or_404(Reel.objects.annotate(n_comments=Count("comments", distinct=True), n_likes=Count("likes", distinct=True)), pk=pk)
    lines = []
    if r.n_comments:
        lines.append(f"Its {_n(r.n_comments, 'comment')} are deleted too.")
    if r.n_likes:
        lines.append(f"{_n(r.n_likes, 'like')} go with it.")
    return r.title, False, lines + _links("reel", r.uid)


def bundle(pk):
    b = get_object_or_404(CustomBundle, pk=pk)
    used = list(b.activities.select_related("exercise").values_list("exercise__title", flat=True))
    if used:
        return b.name, True, [f"Used by {_names(used)}. Move {'it' if len(used) == 1 else 'them'} to another bundle or delete {'it' if len(used) == 1 else 'them'} first."]
    return b.name, False, []


def notification(pk):
    n = get_object_or_404(Notification, pk=pk)
    reads = n.reads.count()
    return n.title, False, ["Learners stop seeing it in their inbox."] + ([f"{_n(reads, 'learner')} had opened it."] if reads else [])


def message(pk):
    m = get_object_or_404(Message, pk=pk)
    return m.name or m.title, False, ["Learners stop seeing it in the app. Its view and tap counts are deleted too."]


def cohort(pk):
    h = get_object_or_404(Cohort.objects.annotate(n=Count("members")), pk=pk)
    lines = [f"{_n(h.n, 'learner')} leave the cohort. Their accounts and progress stay."] if h.n else []
    return h.name, False, lines


CHECKS = {
    "course": course,
    "section": section,
    "activity": activity,
    "exercise": activity,  # older CMS builds ask with these names
    "video": activity,
    "note": activity,
    "reel": reel,
    "custom-bundle": bundle,
    "notification": notification,
    "message": message,
    "cohort": cohort,
}


class UsageView(Staff, APIView):
    """Read access to content is enough: the dialog only explains. The delete itself needs write access."""

    def get(self, request, kind, pk):
        check = CHECKS.get(kind)
        if not check:
            return Response({"detail": f"Unknown kind “{kind}”."}, status=404)
        name, blocked, lines = check(pk)
        return Response({"name": name, "blocked": blocked, "lines": lines})
