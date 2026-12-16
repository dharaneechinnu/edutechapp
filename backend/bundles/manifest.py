"""
Checks for a custom bundle (a reusable template with a manifest.json). Each problem has a code (B1–B29)
so staff and bundle authors can look it up.

Choices, on purpose:
- Works on the files already read by builder.from_zip / from_files (path-escape, type and size checks run there).
- A minimal manifest is enough: id, version, name. Translation keys, payloadSchema and the lms:init
  listener are recommended, not required, so a self-contained game with its own text still uploads.
  The page gets LMSBridge.ready() on load automatically (see lms.js).
- https:// links are a warning, not an error: Curiomate activities already need the internet to open,
  and the sandbox allows https scripts, fonts and images.
"""

import json
import re
from dataclasses import dataclass, field

from .builder import MAX_TOTAL, BundleError

SEMVER = re.compile(r"^(\d+)\.(\d+)\.(\d+)$")
KEBAB = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
EXTERNAL_URL = re.compile(r"(?:https?:)?//[a-z0-9][^\s'\"<>()]*", re.IGNORECASE)
FORBIDDEN = [(r"\blocalStorage\b", "localStorage"), (r"\bsessionStorage\b", "sessionStorage"), (r"\bdocument\.cookie\b", "document.cookie")]
TEXT_TYPES = (".js", ".mjs", ".html", ".htm")


def parse_semver(v) -> tuple[int, int, int] | None:
    m = SEMVER.match(str(v or "").strip())
    return (int(m[1]), int(m[2]), int(m[3])) if m else None


@dataclass
class Checked:
    valid: bool = True
    errors: list = field(default_factory=list)
    warnings: list = field(default_factory=list)
    info: list = field(default_factory=list)
    manifest: dict = field(default_factory=dict)
    files: dict = field(default_factory=dict)

    def error(self, code, message):
        self.errors.append({"code": code, "message": message})
        self.valid = False

    def warn(self, code, message):
        self.warnings.append({"code": code, "message": message})

    def note(self, code, message):
        self.info.append({"code": code, "message": message})

    def report(self) -> dict:
        return {"valid": self.valid, "errors": self.errors, "warnings": self.warnings, "info": self.info, "manifest": self.manifest or None}


def root(files: dict[str, bytes]) -> dict[str, bytes]:
    """A zip or folder of one top folder ("rag/manifest.json"): use that folder as the root."""
    if "manifest.json" in files:
        return files
    tops = {p.split("/", 1)[0] for p in files}
    if len(tops) == 1 and all("/" in p for p in files):
        top = tops.pop() + "/"
        return {p[len(top):]: b for p, b in files.items()}
    return files


def _text(data: bytes) -> str:
    return data.decode("utf-8", "ignore")


def check_bundle(files: dict[str, bytes]) -> Checked:
    r = Checked()
    files = root(files)
    r.files = files
    if not files:
        r.error("B0", "The bundle is empty.")
        return r

    # B1: manifest.json
    if "manifest.json" not in files:
        r.error("B1", "The bundle needs a manifest.json at its top level.")
        return r
    try:
        m = json.loads(files["manifest.json"].decode("utf-8-sig"))
    except (ValueError, UnicodeDecodeError) as e:
        r.error("B1", f"manifest.json isn't valid JSON: {e}")
        return r
    if not isinstance(m, dict):
        r.error("B1", "manifest.json must be a JSON object.")
        return r
    r.manifest = m

    # B2: entry file
    entry = m.get("entry") or "index.html"
    if not isinstance(entry, str) or entry not in files:
        r.error("B2", f"The entry file '{entry}' isn't in the bundle.")
    elif not entry.endswith((".html", ".htm")):
        r.error("B2", "The entry file must be an .html page.")

    # B3, B4, B6: id, version, name
    mid = m.get("id") or ""
    if not mid:
        r.error("B3", "The manifest needs an id, e.g. \"rag-library\".")
    elif not isinstance(mid, str) or not KEBAB.match(mid) or len(mid) > 80:
        r.error("B3", f"The id '{mid}' must be kebab-case: small letters, numbers and dashes.")
    version = m.get("version") or ""
    if not version:
        r.error("B4", "The manifest needs a version, e.g. \"1.0.0\".")
    elif not parse_semver(version):
        r.error("B4", f"The version '{version}' must look like 1.0.0 (MAJOR.MINOR.PATCH).")
    if not m.get("name"):
        r.error("B6", "The manifest needs a name. It's shown in the CMS catalog.")

    # B5, B7: recommended
    if not m.get("minPlayerVersion"):
        r.note("B5", "No minPlayerVersion. Add \"minPlayerVersion\": \"1.0.0\" if the bundle needs a newer app.")
    if not m.get("description"):
        r.warn("B7", "Add a description. It's shown in the CMS catalog.")

    # B8, B9: translation keys
    for code, name in (("B8", "bundleTranslationKeys"), ("B9", "activityTranslationKeys")):
        keys = m.get(name, [])
        if not isinstance(keys, list) or not all(isinstance(k, str) and k for k in keys):
            r.error(code, f"{name} must be a list of text keys.")
        elif not keys:
            r.note(code, f"No {name}. Text the CMS can edit and translate goes here.")

    # B10: payloadSchema
    schema = m.get("payloadSchema")
    if schema is None:
        r.note("B10", "No payloadSchema. Activities using this bundle get an empty payload.")
    elif not isinstance(schema, dict) or schema.get("type") != "object":
        r.error("B10", "payloadSchema must be a JSON Schema object with \"type\": \"object\".")
    else:
        # B17, B18: titles and descriptions for the CMS form
        for name, prop in (schema.get("properties") or {}).items():
            if isinstance(prop, dict) and not prop.get("title"):
                r.warn("B17", f"Payload field '{name}' has no title. The CMS shows its raw name.")
            if isinstance(prop, dict) and not prop.get("description"):
                r.note("B18", f"Payload field '{name}' has no description.")
    sample = m.get("sampleData")
    if sample is not None and not isinstance(sample, dict):
        r.error("B10", "sampleData must be an object with payload and text.")

    # B30: scoring (optional): how the game's score is read, for best scores and leaderboards (scoring.py)
    from .scoring import check as check_scoring

    if m.get("scoring") is None:
        r.note("B30", "No scoring. The score is read as 0-100. Add \"scoring\": {\"type\": \"points\", \"max\": 5000} for a points game with a leaderboard.")
    for problem in check_scoring(m.get("scoring"))[1]:
        r.error("B30", problem)

    # B11: size (the per-file and total checks also ran while reading)
    total = sum(len(b) for b in files.values())
    if total > MAX_TOTAL:
        r.error("B11", f"The bundle is {total / 1024 / 1024:.1f} MB. The limit is {MAX_TOTAL // 1024 // 1024} MB.")

    # B12, B13, B20: what the code does
    all_js, all_css, all_html = [], [], []
    for path, data in files.items():
        low = path.lower()
        if low.endswith(TEXT_TYPES):
            content = _text(data)
            if low.endswith((".html", ".htm")):
                all_html.append(content)
                all_css.append(content)
            all_js.append(content)
            for match in EXTERNAL_URL.finditer(content):
                line = content[: match.start()].count("\n") + 1
                if re.search(r'<script[^>]+src\s*=\s*["\']?\s*$', content[max(0, match.start() - 80): match.start()], re.I):
                    r.warn("B20", f"{path}:{line} loads a script from the internet. The activity won't open offline.")
                else:
                    r.warn("B12", f"{path}:{line} links to {match.group()[:60]}. It needs the internet; prefer a copy inside the bundle.")
                break
            for pattern, api in FORBIDDEN:
                found = re.search(pattern, content)
                if found:
                    line = content[: found.start()].count("\n") + 1
                    r.error("B13", f"{path}:{line} uses {api}. It isn't available in the app's sandbox; use LMSBridge.saveState().")
        elif low.endswith(".css"):
            all_css.append(_text(data))
    js, css, html = "\n".join(all_js), "\n".join(all_css), "\n".join(all_html)

    # B15: viewport
    if isinstance(entry, str) and entry in files and "viewport" not in _text(files[entry]):
        r.warn("B15", f"Add <meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"> to {entry} so it fits a phone.")

    # B16, B21-B29: talking to the app
    if "LMSBridge.ready(" not in js:
        r.note("B16", "No LMSBridge.ready() call. The app calls it for you once the page loads.")
    if "LMSBridge.submit(" not in js:
        r.warn("B21", "No LMSBridge.submit(). The activity can't finish: no XP and the lesson isn't marked done.")
    if '"lms:init"' not in js and "'lms:init'" not in js:
        r.warn("B22", "No \"lms:init\" listener. The bundle won't get the activity's text and payload from the CMS.")
    if '"lms:reset"' not in js and "'lms:reset'" not in js:
        r.note("B23", "No \"lms:reset\" listener. Playing again reloads the page.")
    if 'playSound("endScreen")' in js or "playSound('endScreen')" in js:
        r.warn("B25", "Don't play the endScreen sound; the app's result screen plays its own.")
    if "overscroll-behavior" not in css:
        r.note("B26", "Add overscroll-behavior: none to body to stop rubber-banding on phones.")
    if "LMSBridge.submit(" in js and "hasSubmitted" not in js:
        r.warn("B28", "No hasSubmitted guard. lms:init can fire more than once; guard submit() so it runs once.")

    # B19: tags
    tags = m.get("tags")
    if tags is not None and (not isinstance(tags, list) or not all(isinstance(t, str) for t in tags)):
        r.error("B19", "tags must be a list of words.")
    elif not tags:
        r.note("B19", "Add tags to help find the bundle in the catalog.")
    return r


def checked_or_raise(files: dict[str, bytes]) -> Checked:
    r = check_bundle(files)
    if not r.valid:
        raise BundleError(r.errors[0]["message"])
    return r
