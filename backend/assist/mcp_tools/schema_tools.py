"""`field_schema`: what a content form accepts, so an AI client never guesses a field name, a length or a choice.

Read from the models themselves (required, type, max length, choices), so it cannot drift from what is saved. Fields the
server fills (uid, slug, order, timestamps, who changed it) are left out: sending them does nothing.
"""

from django.db import models

from bundles.models import CustomActivity
from content.models import Activity, ActivityNote, ActivityVideo, Course, Module, Notification, Question, Reel
from .base import Tool, ToolError, obj

SERVER_FIELDS = {"id", "uid", "slug", "order", "created", "updated", "created_by", "updated_by"}
FILE_FIELDS = (models.ImageField, models.FileField)

# type -> (what it is, [(part name, model, fields the part leaves out)], notes)
FORMS = {
    "course": ("A course", [("course", Course, {"modules", "code_file", "code_lines"})], ["Sections are added with their own tool, not here.", "The cover picture is uploaded in the CMS."]),
    "section": ("A section inside a course", [("section", Module, set())], ["Activities are placed in a section afterwards."]),
    "video": ("A video activity", [("activity", Activity, {"course", "type"}), ("video", ActivityVideo, {"activity"})], ["type is always video.", "video_url is a full https:// link or a /media/ path."]),
    "notes": ("A notes activity", [("activity", Activity, {"course", "type"}), ("notes", ActivityNote, {"activity"})], ["type is always notes.", "sections is a list of {heading, text, highlight, code}."]),
    "quiz": ("A quiz activity", [("activity", Activity, {"course", "type"}), ("question", Question, {"exercise", "topic"})], ["type is always quiz.", "Send questions as a list; each has options and the index of the right one in answer."]),
    "game": ("A game: a custom activity that runs an uploaded bundle", [("activity", Activity, {"course", "type"}), ("game", CustomActivity, {"exercise"})], ["type is always custom.", "bundle is the id of an existing bundle; this server does not upload bundle files."]),
    "reel": ("A short video (reel)", [("reel", Reel, set())], ["A reel belongs to a course."]),
    "notification": ("A notification to learners", [("notification", Notification, set())], []),
}


def _field(f):
    kind = "file" if isinstance(f, FILE_FIELDS) else "reference" if f.is_relation else f.get_internal_type()
    out = {"name": f.name, "type": kind, "required": not (f.blank or f.has_default() or f.null or isinstance(f, models.BooleanField))}
    if getattr(f, "max_length", None):
        out["max_length"] = f.max_length
    if f.choices:
        out["choices"] = [value for value, _ in f.choices]
    if f.has_default() and not callable(f.default):
        out["default"] = f.default
    if f.help_text:
        out["help"] = str(f.help_text)
    if kind == "file":
        out["note"] = "Upload it in the CMS; the connector cannot set it."
    return out


def field_schema(args, user):
    form = args.get("type")
    if form not in FORMS:
        raise ToolError(f"Unknown type “{form}”. Use one of: {', '.join(FORMS)}.")
    summary, parts, notes = FORMS[form]
    return {
        "type": form,
        "summary": summary,
        "parts": [{"name": name, "fields": [_field(f) for f in model._meta.get_fields() if getattr(f, "editable", False) and not f.auto_created and not f.many_to_many and f.name not in SERVER_FIELDS | skip]} for name, model, skip in parts],
        "notes": ["New items made by a tool are saved as drafts (is_published false). A person publishes them in the CMS."] + notes,
    }


TOOLS = {
    "field_schema": Tool(False, "What a content form accepts: required fields, types, length limits and choices. Read it before creating or editing a course, section, video, notes, quiz, game, reel or notification.", obj({"type": {"type": "string", "enum": list(FORMS)}}, ["type"]), field_schema),
}
