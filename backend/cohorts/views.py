from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle
from rest_framework.views import APIView

from .models import Cohort, CohortMember
from .service import leaderboard, progress_of


def summary(c: Cohort, user) -> dict:
    nxt = c.sessions.filter(starts_at__gte=timezone.now() - timezone.timedelta(minutes=60)).first()
    return {
        "id": c.id, "name": c.name, "course": c.course.slug, "course_title": c.course.title, "starts_on": c.starts_on, "ends_on": c.ends_on,
        "phase": c.phase, "week": c.week, "members": c.members.count(), "progress": progress_of(user, c),
        "next_session": session_out(nxt) if nxt else None,
    }


def session_out(s) -> dict:
    now = timezone.now()
    end = s.starts_at + timezone.timedelta(minutes=s.duration_minutes)
    return {
        "id": s.id, "title": s.title, "description": s.description, "starts_at": s.starts_at, "duration_minutes": s.duration_minutes,
        "live": s.starts_at - timezone.timedelta(minutes=10) <= now <= end, "past": now > end,
        # The meeting link shows from 15 minutes before; recordings after.
        "meeting_url": s.meeting_url if (s.starts_at - timezone.timedelta(minutes=15) <= now <= end) else None,
        "recording_url": s.recording_url or None,
    }


def mine(user):
    return Cohort.objects.filter(is_active=True, members__user=user).select_related("course").distinct()


class MyCohorts(APIView):
    """GET /api/cohorts/ → the learner's cohorts with progress and the next live session."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response({"cohorts": [summary(c, request.user) for c in mine(request.user)]})


class JoinThrottle(UserRateThrottle):
    scope = "cohort_join"
    rate = "10/hour"  # join codes are short: slow down guessing


class Join(APIView):
    """POST /api/cohorts/join/ {code} → joins a cohort that is open to its code."""

    permission_classes = [IsAuthenticated]
    throttle_classes = [JoinThrottle]

    def post(self, request):
        code = str(request.data.get("code", "")).strip().upper().replace("-", "")[:6]
        cohort = Cohort.objects.filter(join_code=code, is_active=True).select_related("course").first()
        if not cohort or cohort.join_mode != "code":
            return Response({"detail": "That code doesn't match an open cohort. Check it with your mentor."}, status=status.HTTP_404_NOT_FOUND)
        if cohort.phase == "finished":
            return Response({"detail": "This cohort has finished."}, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            locked = Cohort.objects.select_for_update().get(pk=cohort.pk)
            if CohortMember.objects.filter(cohort=locked, user=request.user).exists():
                return Response(summary(cohort, request.user))
            if locked.capacity and locked.members.count() >= locked.capacity:
                return Response({"detail": "This cohort is full."}, status=status.HTTP_400_BAD_REQUEST)
            try:
                CohortMember.objects.create(cohort=locked, user=request.user)
            except IntegrityError:
                pass
        return Response(summary(cohort, request.user), status=status.HTTP_201_CREATED)


class Detail(APIView):
    """GET /api/cohorts/<id>/ → schedule, updates and leaderboard (members only)."""

    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        c = get_object_or_404(mine(request.user), pk=pk)
        board = leaderboard(c)
        me = next((r for r in board if r["user_id"] == request.user.id), None)
        return Response({
            **summary(c, request.user),
            "description": c.description, "mentor_name": c.mentor_name, "community_url": c.community_url or None,
            "sessions": [session_out(s) for s in c.sessions.all()],
            "posts": [{"id": p.id, "text": p.text, "pinned": p.pinned, "created": p.created} for p in c.posts.all()[:50]],
            "leaderboard": [{k: v for k, v in r.items() if k != "user_id"} | {"me": r["user_id"] == request.user.id} for r in board[:20]],
            "my_rank": me["rank"] if me else None,
        })


class Leave(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        CohortMember.objects.filter(cohort_id=pk, user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
