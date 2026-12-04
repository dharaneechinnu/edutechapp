"""CMS: the mentor's instructions and limits (Content admins and up can edit the instructions)."""

from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from cms.views import Staff

from .models import SCREENS, MentorSettings


class MentorSettingsCms(serializers.ModelSerializer):
    class Meta:
        model = MentorSettings
        fields = ["is_enabled", "name", "instructions", "greeting", "suggestions", "daily_limit", "max_message_chars", "history_turns", "screens", "updated"]
        read_only_fields = ["updated"]

    def validate_suggestions(self, v):
        clean = [str(x).strip()[:120] for x in v if str(x).strip()]
        if len(clean) > 6:
            raise serializers.ValidationError("Up to 6 starter questions.")
        return clean

    def validate_screens(self, v):
        bad = [x for x in v if x not in SCREENS]
        if bad:
            raise serializers.ValidationError(f"Unknown screen: {', '.join(bad)}")
        return v

    def validate_instructions(self, v):
        if len(v.strip()) < 40:
            raise serializers.ValidationError("Write at least a few sentences: who the mentor is and how it should help.")
        return v.strip()

    def validate_daily_limit(self, v):
        if not 1 <= v <= 500:
            raise serializers.ValidationError("Use 1 to 500.")
        return v

    def validate_history_turns(self, v):
        if not 2 <= v <= 40:
            raise serializers.ValidationError("Use 2 to 40.")
        return v

    def validate_max_message_chars(self, v):
        if not 200 <= v <= 8000:
            raise serializers.ValidationError("Use 200 to 8000.")
        return v


class MentorSettingsView(Staff, APIView):
    cms_area = "content"

    def get(self, request):
        return Response({**MentorSettingsCms(MentorSettings.get()).data, "all_screens": SCREENS})

    def patch(self, request):
        s = MentorSettingsCms(MentorSettings.get(), data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        s.save(updated_by=request.user)
        return Response({**s.data, "all_screens": SCREENS})
