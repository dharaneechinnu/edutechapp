"""Game tools: pick a bundle, check it, preview how it scores, make a game as a draft, and see what it should connect to.

A game is a custom activity that runs an uploaded bundle (a folder of web files with a manifest). Bundle files are
uploaded in the CMS, never by a tool, so none of these takes a file path. Creating follows drafts.py: a draft, previewed
first, saved through the CMS serializer.
"""

import uuid

from django.db.models import Count

from bundles import scoring
from bundles.custom import info
from bundles.games import BADGES, TOP
from bundles.models import CustomBundle
from cms import coach
from cms.serializers import ActivityCms
from content.models import SectionActivity
from learning import refs
from learning.models import ContentLink

from .. import candidates
from .base import ITEM, Tool, ToolError, obj, ref_arg
from .drafts import DRY_RUN, is_dry, limit_writes, preview, request_of, validated

BUNDLE = {"type": "integer", "description": "A bundle's id from game_list_bundles"}


def _bundle(args, key="bundle"):
    b = CustomBundle.objects.filter(pk=args.get(key)).first() if str(args.get(key) or "").isdigit() else None
    if b is None:
        raise ToolError(f"{key}: no bundle has that id. Call game_list_bundles.")
    return b


def game_list_bundles(args, user):
    rows = CustomBundle.objects.annotate(n_activities=Count("activities")).order_by("name")[:100]
    out = []
    for b in rows:
        i = info(b)
        needs = [k for k in ((b.manifest or {}).get("payloadSchema") or {}).get("required") or [] if isinstance(k, str)]
        out.append({k: i[k] for k in ("id", "name", "description", "manifest_id", "version", "scoring", "activity_count", "tags")} | {"payload_needs": needs})
    return {"bundles": out}


def game_check_bundle(args, user):
    b = _bundle(args)
    manifest = b.manifest or {}
    _, scoring_problems = scoring.check(manifest.get("scoring"))
    paths = {f.get("path") for f in b.files if isinstance(f, dict)}
    problems, notes = list(scoring_problems), []
    if b.entry not in paths:
        problems.append(f"The entry page “{b.entry}” is not among the bundle's files.")
    schema = manifest.get("payloadSchema")
    if schema is not None and not isinstance(schema, dict):
        problems.append("payloadSchema must be an object.")
    if not b.description.strip():
        notes.append("The bundle has no description, so staff can't tell what it is.")
    if "scoring" not in manifest:
        notes.append("No scoring block: it scores as a percent, 0 to 100.")
    if not b.text:
        notes.append("No shared text: every game using it supplies its own words.")
    return {"bundle": b.id, "name": b.name, "version": b.version, "ok": not problems, "problems": problems, "notes": notes, "files": len(paths), "size_bytes": b.size, "used_by": b.activities.count()}


def game_scoring_preview(args, user):
    b = _bundle(args)
    sc = scoring.scoring_of(b)
    unit = sc["label"]
    ranked = sc["leaderboard"]
    badge_lines = [f"{key}: a place in the top {place} among at least {players} players" for key, place, players in BADGES]
    return {
        "bundle": b.id,
        "scoring": sc,
        "says": f"A play scores {'0 to ' + str(sc['max']) if sc['type'] == 'points' else '0 to 100'} {unit}; the {'highest' if sc['better'] == 'higher' else 'lowest'} is best.",
        "leaderboard": ("Shows the top " + str(TOP) + " by first name and last initial only, for students who left “Show me on game leaderboards” on. A student always sees their own best and rank.") if ranked else "No leaderboard for this bundle.",
        "rank_badges": badge_lines if ranked else [],
        "leaderboards_flag": "Ranked lists also need the game_leaderboards flag to be on.",
    }


def game_create_draft(args, user):
    b = _bundle(args)
    custom = {"bundle": b.id, **{k: args[k] for k in ("text", "payload") if k in args}}
    if "game" in args:
        custom["game"] = args["game"]
    if "leaderboard" in args:
        custom["leaderboard"] = args["leaderboard"]
    data = {"type": "custom", "title": args.get("title", ""), "custom": custom, "is_published": False}
    if args.get("translations"):
        data["translations"] = args["translations"]
    s = validated(ActivityCms(data=data, context={"request": request_of(user)}))
    advice = coach.check("game", {"title": data["title"], "bundle": b.id, "translations": args.get("translations")})
    if is_dry(args):
        return preview({"title": data["title"], "bundle": f"{b.name} v{b.version}", "is_published": False}, "A draft game", advice)
    limit_writes(user)
    a = s.save(created_by=user, updated_by=user)
    return {"created": {"item": f"activity:{a.uid}", "id": a.id, "title": a.title, "type": a.type, "is_published": False, "edit_url": f"/activities/{a.uid}/edit"}, "advice": advice}


RELATION = {  # (from type, to type) -> relation; anything else is "related"
    ("video", "quiz"): "practice", ("notes", "quiz"): "practice", ("reel", "quiz"): "practice",
    ("video", "custom"): "practice", ("notes", "custom"): "practice", ("reel", "custom"): "practice",
    ("quiz", "video"): "alternative", ("quiz", "notes"): "alternative", ("custom", "video"): "alternative", ("custom", "notes"): "alternative",
    ("reel", "course"): "next", ("reel", "video"): "next", ("reel", "notes"): "next",
}
MIN_SCORE = 1.0  # a shared topic (2) or a strongly overlapping title; weaker matches are noise
MAX_SUGGESTED = 5


def coach_connect_suggestions(args, user):
    ref = ref_arg(args)
    row = refs.MODELS[ref.kind].objects.filter(uid=ref.uid).first()
    if row is None:
        raise ToolError(f"No {ref.kind} has that id.")
    mine = getattr(row, "type", None) or ref.kind
    outgoing = ContentLink.objects.filter(source_kind=ref.kind, source_uid=ref.uid)
    linked = {(l.target_kind, l.target_uid) for l in outgoing}
    in_section = ref.kind != "activity" or SectionActivity.objects.filter(activity=row).exists()
    pointed_at = ContentLink.objects.filter(target_kind=ref.kind, target_uid=ref.uid).count()
    out = []
    for c in candidates.find(ref, row.title):
        if c["score"] < MIN_SCORE:
            continue
        kind, _, uid = c["item"].partition(":")
        if (kind, uuid.UUID(uid)) in linked:
            continue
        reason = f"same topic: {c['topic']}" if c["topic"] else "similar title"
        out.append({"target": c["item"], "title": c["title"], "relation": RELATION.get((mine, c["type"]), "related"), "reason": reason})
        if len(out) == MAX_SUGGESTED:
            break
    dead = []
    if not in_section:
        dead.append(coach.CHECKS["not_in_section"][1])
    if not outgoing.exists():
        dead.append(coach.CHECKS["no_next_step"][1])
    if not pointed_at and ref.kind != "course":
        dead.append("Nothing links to this item, so learners only find it by browsing.")
    return {"item": str(ref), "dead_ends": dead, "suggested_links": out, "next": "Pass the links you agree with to propose_links; a person accepts them in the review queue." if out else "No close matches yet."}


TOOLS = {
    "game_list_bundles": Tool(False, "The game bundles staff have uploaded: what each is, how it scores, and what payload a game made from it needs.", obj({}), game_list_bundles),
    "game_check_bundle": Tool(False, "Check an uploaded bundle: entry page present, scoring block valid, payload schema readable, and how many games use it.", obj({"bundle": BUNDLE}, ["bundle"]), game_check_bundle),
    "game_scoring_preview": Tool(False, "Say in plain words how a bundle scores, what the leaderboard shows and which rank badges exist.", obj({"bundle": BUNDLE}, ["bundle"]), game_scoring_preview),
    "game_create_draft": Tool(True, "Create a game (a custom activity running an existing bundle) as a draft. Bundle files are uploaded in the CMS, never here.", obj({"title": {"type": "string", "maxLength": 80}, "bundle": BUNDLE, "text": {"type": "object", "description": "{language: {key: value}} words for this game"}, "payload": {"type": "object", "description": "The bundle's own data; see payload_needs"}, "game": {"type": "boolean", "description": "Also show in the Games tab (default true)"}, "leaderboard": {"type": "boolean"}, "translations": {"type": "object"}, "dry_run": DRY_RUN}, ["title", "bundle"]), game_create_draft),
    "coach_connect_suggestions": Tool(False, "Dead ends of an item and up to 5 close matches it could link to, each with a relation. Pass the ones you agree with to propose_links.", obj({"item": ITEM}, ["item"]), coach_connect_suggestions),
}
