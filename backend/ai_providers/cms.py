"""CMS API for AI providers: Admins and Super admins (Settings area). Keys are write-only."""

from datetime import timedelta

from django.db.models import Count, Q, Sum
from django.utils import timezone
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from cms.views import Staff

from .client import test
from .models import KINDS, AIProvider, AIUsage


class ProviderCms(serializers.ModelSerializer):
    api_key = serializers.CharField(write_only=True, required=False, allow_blank=True, trim_whitespace=True, max_length=400)
    has_key = serializers.BooleanField(read_only=True)
    endpoint = serializers.CharField(read_only=True)

    class Meta:
        model = AIProvider
        fields = [
            "id", "name", "kind", "model", "base_url", "endpoint", "api_key", "has_key", "key_hint", "is_enabled", "priority",
            "max_output_tokens", "timeout_seconds", "effort", "last_test_ok", "last_test_at", "last_test_message", "updated",
        ]
        read_only_fields = ["key_hint", "last_test_ok", "last_test_at", "last_test_message", "updated"]

    def validate(self, d):
        kind = d.get("kind", getattr(self.instance, "kind", ""))
        base = d.get("base_url", getattr(self.instance, "base_url", ""))
        if kind == "custom" and not base:
            raise serializers.ValidationError({"base_url": "Add the endpoint URL for this provider."})
        if base and not base.startswith("https://"):
            raise serializers.ValidationError({"base_url": "Use an https:// URL."})
        if not self.instance and not d.get("api_key"):
            raise serializers.ValidationError({"api_key": "Add the API key."})
        if not 64 <= d.get("max_output_tokens", 1500) <= 16000:
            raise serializers.ValidationError({"max_output_tokens": "Use 64 to 16000."})
        if not 5 <= d.get("timeout_seconds", 45) <= 120:
            raise serializers.ValidationError({"timeout_seconds": "Use 5 to 120 seconds."})
        if kind != "anthropic":
            d["effort"] = ""
        return d

    def _key(self, inst, key):
        if key is not None and key != "":
            inst.set_key(key)
            inst.last_test_ok = None  # a new key needs a new test
            inst.save()

    def create(self, d):
        key = d.pop("api_key", "")
        inst = super().create(d)
        self._key(inst, key)
        return inst

    def update(self, inst, d):
        key = d.pop("api_key", None)
        inst = super().update(inst, d)
        self._key(inst, key)  # empty = keep the current key
        return inst


class ProviderViewSet(Staff, viewsets.ModelViewSet):
    cms_area = "settings"
    serializer_class = ProviderCms
    queryset = AIProvider.objects.all()
    pagination_class = None

    def perform_create(self, s):
        s.save(updated_by=self.request.user)

    def perform_update(self, s):
        s.save(updated_by=self.request.user)

    @action(detail=True, methods=["post"])
    def test(self, request, pk=None):
        ok, message, ms = test(self.get_object())
        return Response({"ok": ok, "message": message, "latency_ms": ms})


class ProviderKinds(Staff, APIView):
    """The provider types the CMS can add, with their default endpoints."""

    cms_area = "settings"

    def get(self, request):
        return Response([{"kind": k, "label": v["label"], "base_url": v["base_url"]} for k, v in KINDS.items()])


class UsageView(Staff, APIView):
    """Last 7 days: calls, failures, tokens and speed per provider."""

    cms_area = "settings"
    cms_read_area = "content"

    def get(self, request):
        since = timezone.now() - timedelta(days=7)
        rows = (
            AIUsage.objects.filter(created__gte=since).values("provider_id", "provider_label")
            .annotate(calls=Count("id"), failed=Count("id", filter=Q(ok=False)), tin=Sum("input_tokens"), tout=Sum("output_tokens"), ms=Sum("latency_ms"))
            .order_by("-calls")
        )
        out = []
        for r in rows:
            good = r["calls"] - r["failed"]
            out.append({
                "provider": r["provider_label"] or "Deleted provider", "calls": r["calls"], "failed": r["failed"],
                "input_tokens": r["tin"] or 0, "output_tokens": r["tout"] or 0, "avg_ms": round((r["ms"] or 0) / good) if good else None,
            })
        today = AIUsage.objects.filter(created__date=timezone.localdate(), ok=True, feature="mentor")
        return Response({"providers": out, "mentor_today": today.count(), "learners_today": today.values("user").distinct().count()})
