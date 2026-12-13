"""CMS: create cohorts, add or remove members, schedule sessions, post updates. Content admins and up."""

import re

from django.db.models import Count
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from accounts.models import User
from cms.serializers import SlugRef
from cms.views import Staff, UidLookup
from content.models import Course

from .models import Cohort, CohortMember, CohortPost, CohortSession, new_join_code
from .service import leaderboard


class SessionCms(serializers.ModelSerializer):
    class Meta:
        model = CohortSession
        fields = ["id", "title", "description", "starts_at", "duration_minutes", "meeting_url", "recording_url"]

    def validate(self, d):
        for f in ("meeting_url", "recording_url"):
            if d.get(f) and not d[f].startswith("https://"):
                raise serializers.ValidationError({f: "Use an https:// link."})
        if not 5 <= d.get("duration_minutes", 60) <= 480:
            raise serializers.ValidationError({"duration_minutes": "Use 5 to 480 minutes."})
        return d


class PostCms(serializers.ModelSerializer):
    class Meta:
        model = CohortPost
        fields = ["id", "text", "pinned", "created"]
        read_only_fields = ["created"]


class CohortCms(serializers.ModelSerializer):
    course = SlugRef(Course)
    course_title = serializers.CharField(source="course.title", read_only=True)
    phase = serializers.CharField(read_only=True)
    week = serializers.IntegerField(read_only=True)
    member_count = serializers.IntegerField(read_only=True)
    sessions = SessionCms(many=True, read_only=True)
    posts = PostCms(many=True, read_only=True)

    class Meta:
        model = Cohort
        fields = [
            "id", "uid", "name", "course", "course_title", "description", "starts_on", "ends_on", "capacity", "join_mode", "join_code",
            "mentor_name", "community_url", "is_active", "phase", "week", "member_count", "sessions", "posts", "updated",
        ]
        read_only_fields = ["join_code", "updated"]

    def validate(self, d):
        start = d.get("starts_on", getattr(self.instance, "starts_on", None))
        end = d.get("ends_on", getattr(self.instance, "ends_on", None))
        if start and end and end < start:
            raise serializers.ValidationError({"ends_on": "The end can't be before the start."})
        if d.get("community_url") and not d["community_url"].startswith("https://"):
            raise serializers.ValidationError({"community_url": "Use an https:// link."})
        return d


class CohortViewSet(UidLookup, Staff, viewsets.ModelViewSet):
    cms_area = "content"
    serializer_class = CohortCms
    pagination_class = None

    def get_queryset(self):
        return Cohort.objects.select_related("course").prefetch_related("sessions", "posts").annotate(member_count=Count("members"))

    def perform_create(self, s):
        s.save(created_by=self.request.user)

    @action(detail=True, methods=["post"])
    def new_code(self, request, pk=None):
        """A new join code; the old one stops working."""
        c = self.get_object()
        c.join_code = new_join_code()
        c.save(update_fields=["join_code", "updated"])
        return Response({"join_code": c.join_code})

    # ---------- members ----------

    @action(detail=True, methods=["get", "post"])
    def members(self, request, pk=None):
        c = self.get_object()
        if request.method == "POST":
            phones = [re.sub(r"\D", "", str(p))[-10:] for p in request.data.get("phones", [])]
            phones = [p for p in phones if re.fullmatch(r"[6-9]\d{9}", p)]
            if not phones:
                return Response({"detail": "Add at least one valid mobile number."}, status=status.HTTP_400_BAD_REQUEST)
            users = {u.phone: u for u in User.objects.filter(phone__in=phones)}
            added, missing = 0, []
            for p in phones:
                u = users.get(p)
                if not u:
                    missing.append(p)
                    continue
                _, made = CohortMember.objects.get_or_create(cohort=c, user=u, defaults={"added_by": request.user})
                added += made
            return Response({"added": added, "not_found": missing})
        rows = leaderboard(c)
        users = {u.id: u for u in User.objects.filter(id__in=[r["user_id"] for r in rows])}
        return Response([
            {**r, "full_name": users[r["user_id"]].name, "phone": f"•••• {users[r['user_id']].phone[-4:]}"} for r in rows
        ])

    @action(detail=True, methods=["delete"], url_path=r"members/(?P<user_id>\d+)")
    def remove_member(self, request, pk=None, user_id=None):
        CohortMember.objects.filter(cohort_id=self.get_object().id, user_id=user_id).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    # ---------- sessions and updates ----------

    def _child(self, request, model, ser, child_id=None):
        c = self.get_object()
        inst = get_object_or_404(model, pk=child_id, cohort=c) if child_id else None
        if request.method == "DELETE":
            inst.delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        s = ser(inst, data=request.data, partial=bool(inst))
        s.is_valid(raise_exception=True)
        extra = {"cohort": c}
        if model is CohortPost and not inst:
            extra["created_by"] = request.user
        s.save(**extra)
        return Response(s.data, status=status.HTTP_200_OK if inst else status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def sessions(self, request, pk=None):
        return self._child(request, CohortSession, SessionCms)

    @action(detail=True, methods=["patch", "delete"], url_path=r"sessions/(?P<child>\d+)")
    def session(self, request, pk=None, child=None):
        return self._child(request, CohortSession, SessionCms, child)

    @action(detail=True, methods=["post"])
    def posts(self, request, pk=None):
        return self._child(request, CohortPost, PostCms)

    @action(detail=True, methods=["patch", "delete"], url_path=r"posts/(?P<child>\d+)")
    def post(self, request, pk=None, child=None):
        return self._child(request, CohortPost, PostCms, child)
