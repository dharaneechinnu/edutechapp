"""Connections between content, and the minimal record of how students use the suggestions built from them.

A ContentLink says "after (or instead of) this item, this other item helps", with a relation that decides where the
app shows it (recommend.py). Items are referred to by (kind, uid), see refs.py.
"""

import uuid

from django.conf import settings
from django.db import models
from django.db.models import F, Q


class ContentLink(models.Model):
    RELATIONS = [
        ("next", "Next: what to do after this"),
        ("related", "Related: same idea, another way in"),
        ("practice", "Practice: try it yourself"),
        ("prerequisite", "Before this: what to know first"),
        ("alternative", "Another way: explains it differently (after a failed quiz)"),
        ("advanced", "Go further: harder, for after a pass"),
    ]
    KINDS = [("course", "Course"), ("activity", "Activity"), ("reel", "Reel")]
    ORIGINS = [("staff", "Staff"), ("ai", "AI suggestion")]

    uid = models.UUIDField(default=uuid.uuid4, unique=True, editable=False, help_text="Permanent reference. Never changes")
    source_kind = models.CharField(max_length=10, choices=KINDS)
    source_uid = models.UUIDField()
    target_kind = models.CharField(max_length=10, choices=KINDS)
    target_uid = models.UUIDField()
    relation = models.CharField(max_length=12, choices=RELATIONS)
    order = models.PositiveIntegerField(default=0)
    note = models.CharField(max_length=120, blank=True, help_text="Optional line shown under the suggestion. Plain text")
    origin = models.CharField(max_length=5, choices=ORIGINS, default="staff")
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+", editable=False)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+", editable=False)

    class Meta:
        ordering = ["order", "id"]
        constraints = [
            models.UniqueConstraint(fields=["source_kind", "source_uid", "target_kind", "target_uid", "relation"], name="one_link_per_relation"),
            models.CheckConstraint(condition=~Q(source_kind=F("target_kind"), source_uid=F("target_uid")), name="link_not_to_itself"),
        ]
        indexes = [models.Index(fields=["source_kind", "source_uid"]), models.Index(fields=["target_kind", "target_uid"])]

    def __str__(self):
        return f"{self.source_kind}:{self.source_uid} -{self.relation}-> {self.target_kind}:{self.target_uid}"


class ContentLinkTranslation(models.Model):
    """A link's note in another language; empty falls back to English."""

    link = models.ForeignKey(ContentLink, related_name="translations", on_delete=models.CASCADE)
    language = models.ForeignKey("i18n.Language", related_name="+", on_delete=models.CASCADE)
    note = models.CharField(max_length=120, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["link", "language"], name="one_link_translation_per_language")]


SURFACES = [
    ("reel", "After a reel"),
    ("lesson", "On a lesson (video or notes)"),
    ("quiz_fail", "After a failed quiz"),
    ("quiz_pass", "After a passed quiz or finished activity"),
    ("course_done", "After finishing a course"),
]


class RecEvent(models.Model):
    """A student opened a suggested item, or finished it. Nothing else is stored per student (no views, no taps)."""

    EVENTS = [("opened", "Opened"), ("completed", "Completed")]

    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.CASCADE, related_name="+")
    device = models.CharField(max_length=64, blank=True, help_text="Signed-out students, like reel views")
    link = models.ForeignKey(ContentLink, null=True, on_delete=models.SET_NULL, related_name="events")
    surface = models.CharField(max_length=12, choices=SURFACES)
    event = models.CharField(max_length=10, choices=EVENTS)
    created = models.DateTimeField(auto_now_add=True, db_index=True)


class RecDaily(models.Model):
    """How many times a suggestion was shown, per day and place: a count, never a row per student."""

    date = models.DateField()
    link = models.ForeignKey(ContentLink, on_delete=models.CASCADE, related_name="daily")
    surface = models.CharField(max_length=12, choices=SURFACES)
    shown = models.PositiveIntegerField(default=0)
    # Filled by `prune_rec_events` from RecEvent rows older than the retention window, so totals survive the cleanup.
    opened = models.PositiveIntegerField(default=0)
    completed = models.PositiveIntegerField(default=0)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["date", "link", "surface"], name="one_daily_row")]


# ---------- what an item is about (taxonomy and metadata) ----------


class Audited(models.Model):
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+", editable=False)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+", editable=False)

    class Meta:
        abstract = True


class Subject(Audited):
    """A subject staff choose from: Maths, Science, Python… One list for the whole institute."""

    uid = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    name = models.CharField(max_length=60, unique=True)
    slug = models.SlugField(max_length=60, unique=True)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "name"]

    def __str__(self):
        return self.name


class Topic(Audited):
    """A topic inside a subject, or a subtopic (parent set). Two levels only, so the list stays easy to pick from."""

    uid = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    subject = models.ForeignKey(Subject, related_name="topics", on_delete=models.CASCADE)
    parent = models.ForeignKey("self", null=True, blank=True, related_name="children", on_delete=models.CASCADE)
    name = models.CharField(max_length=80)
    slug = models.SlugField(max_length=80)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "name"]
        constraints = [models.UniqueConstraint(fields=["subject", "parent", "slug"], name="one_topic_slug_per_level")]

    def __str__(self):
        return self.name


class Tag(models.Model):
    """A free tag, kept lower-case so "Loops" and "loops" are one tag."""

    name = models.CharField(max_length=40, unique=True)
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class ContentMeta(Audited):
    """What an item is about and who it suits. One row per item, made the first time staff save it (refs.py kinds)."""

    DIFFICULTY = [("intro", "Intro"), ("core", "Core"), ("stretch", "Stretch")]
    AUDIENCE = [("any", "Anyone"), ("school", "School"), ("college", "College")]
    KINDS = [("course", "Course"), ("activity", "Activity"), ("reel", "Reel"), ("path", "Learning path")]

    kind = models.CharField(max_length=10, choices=KINDS)
    uid = models.UUIDField()
    description = models.CharField(max_length=300, blank=True, help_text="One or two plain sentences")
    subject = models.ForeignKey(Subject, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    topic = models.ForeignKey(Topic, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    subtopic = models.ForeignKey(Topic, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    tags = models.ManyToManyField(Tag, blank=True, related_name="items")
    objectives = models.JSONField(default=list, blank=True, help_text="What a learner can do after it, a few short lines")
    difficulty = models.CharField(max_length=8, choices=DIFFICULTY, blank=True)
    audience = models.CharField(max_length=8, choices=AUDIENCE, default="any")
    class_from = models.PositiveSmallIntegerField(null=True, blank=True, help_text="School class, 1-12")
    class_to = models.PositiveSmallIntegerField(null=True, blank=True)
    minutes = models.PositiveSmallIntegerField(null=True, blank=True)
    origin = models.JSONField(default=dict, blank=True, help_text='Who filled each field: {"description": "ai"}; missing = staff')
    reviewed = models.BooleanField(default=True, help_text="False while an AI-filled field waits for a person to check it")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["kind", "uid"], name="one_meta_per_item")]

    def __str__(self):
        return f"meta {self.kind}:{self.uid}"


class ContentMetaTranslation(models.Model):
    """Description and objectives in another language; empty falls back to English."""

    meta = models.ForeignKey(ContentMeta, related_name="translations", on_delete=models.CASCADE)
    language = models.ForeignKey("i18n.Language", related_name="+", on_delete=models.CASCADE)
    description = models.CharField(max_length=300, blank=True)
    objectives = models.JSONField(default=list, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["meta", "language"], name="one_meta_translation_per_language")]
