from django.conf import settings
from django.db import models


class Suggestion(models.Model):
    """One AI-assisted proposal for staff to accept, edit or reject: the audit log for AI changes to content.

    Holds the validated proposal and who asked and decided, never the prompt, the provider key or any learner data.
    Nothing reaches students until a person accepts it, and even then a path stays a draft until someone publishes it.
    """

    KINDS = [("metadata", "Subject and tags"), ("links", "Next steps"), ("path", "Learning path"), ("duplicate", "Possible duplicates"), ("notify", "Learner notification")]
    STATUS = [("pending", "Waiting for review"), ("accepted", "Accepted"), ("edited", "Accepted with changes"), ("rejected", "Rejected"), ("failed", "Failed")]
    SOURCES = [("cms", "CMS"), ("mcp", "MCP client")]

    kind = models.CharField(max_length=10, choices=KINDS)
    target_kind = models.CharField(max_length=10, blank=True, help_text="The item it is about (empty for a new path)")
    target_uid = models.UUIDField(null=True, blank=True)
    payload = models.JSONField(default=dict, blank=True, help_text="The proposal, after validation")
    edited_payload = models.JSONField(null=True, blank=True, help_text="What staff accepted, when they changed it")
    result = models.JSONField(default=dict, blank=True, help_text="What accepting wrote, e.g. link or path ids")
    status = models.CharField(max_length=10, choices=STATUS, default="pending", db_index=True)
    source = models.CharField(max_length=4, choices=SOURCES, default="cms")
    provider_label = models.CharField(max_length=80, blank=True)
    model = models.CharField(max_length=80, blank=True)
    error = models.CharField(max_length=120, blank=True, help_text="Why it failed, in plain words (no provider details)")
    requested_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    decided_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    decided_at = models.DateTimeField(null=True, blank=True)
    created = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created"]
        indexes = [models.Index(fields=["target_kind", "target_uid"])]

    def __str__(self):
        return f"{self.get_kind_display()} · {self.get_status_display()}"
