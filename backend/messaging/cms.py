"""CMS API for in-app messages (Content admins and up can edit; Content viewers can look)."""

import json

from django.db.models import Count, Q
from rest_framework import parsers, serializers, viewsets

from cms.serializers import FlagCms
from cms.views import Staff, UidLookup
from config.parsers import ObjectJSONParser
from i18n.lang import DEFAULT, active_codes

from .models import Message
from .service import TEXT

MAX = {"title": 80, "body": 400, "button_label": 30, "dismiss_label": 30}


class MessageCms(serializers.ModelSerializer):
    status = serializers.CharField(read_only=True)
    stats = serializers.SerializerMethodField()
    remove_image = serializers.BooleanField(write_only=True, required=False)

    class Meta:
        model = Message
        fields = [
            "id", "uid", "name", "style", "trigger", "trigger_value", "title", "body", "button_label", "button_link", "dismiss_label",
            "translations", "icon", "image", "remove_image", "color", "audience", "platforms", "min_app_version", "testers",
            "frequency", "priority", "starts_at", "ends_at", "is_active", "status", "stats", "updated",
        ]
        read_only_fields = ["updated"]

    def get_stats(self, m):
        shown = getattr(m, "n_shown", 0) or 0
        clicked = getattr(m, "n_clicked", 0) or 0
        return {
            "shown": shown,
            "clicked": clicked,
            "dismissed": getattr(m, "n_dismissed", 0) or 0,
            "people": getattr(m, "n_people", 0) or 0,
            "click_rate": round(100 * clicked / shown) if shown else None,
        }

    def to_internal_value(self, data):
        # Multipart forms (image upload) send lists and objects as JSON strings.
        if hasattr(data, "getlist"):
            data = {k: data.get(k) for k in data.keys()}
            for k, empty in (("platforms", "[]"), ("testers", "[]"), ("translations", "{}")):
                if isinstance(data.get(k), str):
                    data[k] = json.loads(data[k] or empty)
            for k in ("is_active", "remove_image"):
                if isinstance(data.get(k), str):
                    data[k] = data[k].lower() in ("1", "true", "on")
            for k in ("starts_at", "ends_at"):
                if data.get(k) in ("", "null"):
                    data[k] = None
        return super().to_internal_value(data)

    def validate_platforms(self, v):
        bad = [p for p in v if p not in Message.PLATFORMS]
        if bad:
            raise serializers.ValidationError(f"Unknown platform: {', '.join(bad)}")
        return v

    def validate_testers(self, v):
        return FlagCms().validate_testers(v)

    def validate_translations(self, v):
        if not isinstance(v, dict):
            raise serializers.ValidationError("Expected {language: {field: text}}.")
        codes = active_codes() - {DEFAULT}
        out = {}
        for code, fields in v.items():
            if code not in codes:
                raise serializers.ValidationError(f"Unknown language: {code}")
            if not isinstance(fields, dict):
                raise serializers.ValidationError(f"{code}: expected fields.")
            clean = {k: str(fields.get(k) or "").strip() for k in TEXT}
            for k, n in MAX.items():
                if len(clean[k]) > n:
                    raise serializers.ValidationError(f"{code} {k.replace('_', ' ')}: at most {n} characters.")
            if any(clean.values()):
                out[code] = {k: x for k, x in clean.items() if x}
        return out

    def validate(self, data):
        inst = self.instance
        get = lambda k: data.get(k, getattr(inst, k, None) if inst else None)  # noqa: E731
        m = Message(**{k: get(k) or "" for k in ("trigger", "trigger_value", "button_label", "button_link")})
        m.starts_at, m.ends_at = get("starts_at"), get("ends_at")
        from django.core.exceptions import ValidationError as DjangoError

        try:
            m.clean()
        except DjangoError as e:
            raise serializers.ValidationError(e.message_dict)
        if get("trigger") == "course_done" and get("trigger_value"):
            from content.models import Course

            if not Course.objects.filter(slug=get("trigger_value")).exists():
                raise serializers.ValidationError({"trigger_value": "No course with that ID."})
        if data.get("trigger") and data["trigger"] in ("app_open", "lesson_done", "practice_done"):
            data["trigger_value"] = ""
        return data

    def update(self, inst, validated):
        if validated.pop("remove_image", False) and inst.image:
            inst.image.delete(save=False)
            inst.image = None
        return super().update(inst, validated)

    def create(self, validated):
        validated.pop("remove_image", None)
        return super().create(validated)


class MessageViewSet(UidLookup, Staff, viewsets.ModelViewSet):
    cms_area = "content"
    serializer_class = MessageCms
    parser_classes = [ObjectJSONParser, parsers.MultiPartParser, parsers.FormParser]
    pagination_class = None

    def get_queryset(self):
        return Message.objects.annotate(
            n_shown=Count("events", filter=Q(events__kind="shown")),
            n_clicked=Count("events", filter=Q(events__kind="clicked")),
            n_dismissed=Count("events", filter=Q(events__kind="dismissed")),
            n_people=Count("events__user", filter=Q(events__kind="shown"), distinct=True)
            + Count("events__device", filter=Q(events__kind="shown", events__user__isnull=True), distinct=True),
        )

    def perform_create(self, serializer):
        serializer.save(updated_by=self.request.user)

    def perform_update(self, serializer):
        serializer.save(updated_by=self.request.user)
