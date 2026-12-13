from django.db.models import Count, Q

from content.models import SectionActivity
from engagement.models import LessonDone

from .models import Cohort


def display_name(user) -> str:
    """First name and last initial only, so members don't see each other's full names or numbers."""
    parts = (user.name or "").split()
    if not parts:
        return f"Learner {user.phone[-2:]}" if user.phone else "Learner"
    return parts[0] if len(parts) == 1 else f"{parts[0]} {parts[-1][0]}."


def leaderboard(cohort: Cohort) -> list[dict]:
    """Members ranked by activities done in the cohort's course (ties: who joined first)."""
    total = SectionActivity.objects.filter(module__courses=cohort.course).count()
    members = (
        cohort.members.select_related("user")
        .annotate(done=Count("user__lessons_done", filter=Q(user__lessons_done__lesson__module__courses=cohort.course), distinct=True))
        .order_by("-done", "joined_at")
    )
    out, rank, last = [], 0, None
    for i, m in enumerate(members, start=1):
        if m.done != last:
            rank, last = i, m.done
        out.append({
            "user_id": m.user_id, "rank": rank, "name": display_name(m.user), "done": m.done, "total": total,
            "percent": round(100 * m.done / total) if total else 0, "streak": m.user.streak,
        })
    return out


def progress_of(user, cohort: Cohort) -> dict:
    total = SectionActivity.objects.filter(module__courses=cohort.course).count()
    done = LessonDone.objects.filter(user=user, lesson__module__courses=cohort.course).count()
    return {"done": done, "total": total, "percent": round(100 * done / total) if total else 0}
