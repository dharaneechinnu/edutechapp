"""Turn an upload (zip, a folder of files, or HTML/CSS/JS typed in the CMS) into a safe, checked bundle."""

import io
import posixpath
import re
import zipfile
from dataclasses import dataclass

from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.db import transaction

from .models import ActivityBundle, new_key

MAX_FILES = 400
MAX_FILE = 15 * 1024 * 1024
MAX_TOTAL = 30 * 1024 * 1024
ENTRY = "index.html"
ALLOWED = {
    "html", "htm", "css", "js", "mjs", "json", "txt", "md", "csv", "xml", "svg", "png", "jpg", "jpeg", "gif", "webp", "avif",
    "ico", "bmp", "woff", "woff2", "ttf", "otf", "mp3", "wav", "ogg", "m4a", "mp4", "webm", "wasm", "map",
}
SKIP = re.compile(r"(^|/)(__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini|\.git)(/|$)")


class BundleError(ValueError):
    """Shown to the CMS user as is."""


@dataclass
class Built:
    files: dict[str, bytes]
    source: str
    code: dict


def clean_path(raw: str) -> str | None:
    """A safe relative path inside the bundle, or None to skip the file. Refuses anything that escapes it."""
    p = (raw or "").replace("\\", "/").strip()
    if not p or p.endswith("/") or SKIP.search(p):
        return None
    if p.startswith("/") or re.match(r"^[A-Za-z]:", p) or "\x00" in p:
        raise BundleError(f"Unsafe file path: {raw}")
    norm = posixpath.normpath(p)
    if norm.startswith("..") or "/../" in f"/{norm}/":
        raise BundleError(f"Unsafe file path: {raw}")
    if any(part.startswith(".") for part in norm.split("/")):
        return None  # hidden files
    ext = norm.rsplit(".", 1)[-1].lower() if "." in norm else ""
    if ext not in ALLOWED:
        raise BundleError(f"{norm}: .{ext or '(no extension)'} files aren't allowed. Use web files: html, css, js, json, images, fonts, audio, video.")
    if len(norm) > 200:
        raise BundleError(f"File path too long: {norm[:60]}…")
    return norm


def check(files: dict[str, bytes]) -> dict[str, bytes]:
    if not files:
        raise BundleError("The bundle is empty.")
    if len(files) > MAX_FILES:
        raise BundleError(f"Too many files ({len(files)}). The limit is {MAX_FILES}.")
    total = sum(len(b) for b in files.values())
    if total > MAX_TOTAL:
        raise BundleError(f"The bundle is {total // 1024 // 1024} MB. The limit is {MAX_TOTAL // 1024 // 1024} MB.")
    # A zip of one folder ("my-game/index.html") is fine: use that folder as the root.
    if ENTRY not in files:
        tops = {p.split("/", 1)[0] for p in files}
        if len(tops) == 1 and all("/" in p for p in files):
            top = tops.pop() + "/"
            files = {p[len(top):]: b for p, b in files.items()}
    if ENTRY not in files:
        raise BundleError("The bundle needs an index.html at its top level. That's the page the app opens.")
    return files


def from_zip(upload) -> dict[str, bytes]:
    try:
        z = zipfile.ZipFile(upload)
    except zipfile.BadZipFile:
        raise BundleError("That isn't a valid .zip file.") from None
    infos = [i for i in z.infolist() if not i.is_dir()]
    if len(infos) > MAX_FILES * 2:
        raise BundleError(f"Too many files in the zip. The limit is {MAX_FILES}.")
    # Check sizes before unpacking anything (protects against zip bombs).
    if sum(i.file_size for i in infos) > MAX_TOTAL:
        raise BundleError(f"Unzipped, the bundle is over {MAX_TOTAL // 1024 // 1024} MB.")
    out = {}
    for info in infos:
        path = clean_path(info.filename)
        if path is None:
            continue
        if info.file_size > MAX_FILE:
            raise BundleError(f"{path} is over {MAX_FILE // 1024 // 1024} MB.")
        with z.open(info) as f:
            data = f.read(MAX_FILE + 1)
        if len(data) > MAX_FILE:
            raise BundleError(f"{path} is over {MAX_FILE // 1024 // 1024} MB.")
        out[path] = data
    return out


def from_files(uploads, paths) -> dict[str, bytes]:
    """Loose files or a whole folder picked in the browser; `paths` keeps their folders."""
    out = {}
    for i, f in enumerate(uploads):
        raw = paths[i] if i < len(paths) and paths[i] else f.name
        # A picked folder arrives as "my-game/css/app.css"; check() strips the shared top folder.
        path = clean_path(raw)
        if path is None:
            continue
        if f.size > MAX_FILE:
            raise BundleError(f"{path} is over {MAX_FILE // 1024 // 1024} MB.")
        out[path] = f.read()
    return out


PAGE = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Activity</title>
<link rel="stylesheet" href="style.css">
</head>
<body>
{html}
<script src="script.js"></script>
</body>
</html>
"""


def from_code(html: str, css: str, js: str) -> dict[str, bytes]:
    """HTML, CSS and JS typed in the CMS. A page fragment gets a full page around it."""
    if not html.strip():
        raise BundleError("Add some HTML.")
    if re.search(r"<html[\s>]", html, re.I):
        page = html
        if css.strip() and "style.css" not in page:
            page = re.sub(r"</head>", '<link rel="stylesheet" href="style.css">\n</head>', page, count=1, flags=re.I)
        if js.strip() and "script.js" not in page:
            page = re.sub(r"</body>", '<script src="script.js"></script>\n</body>', page, count=1, flags=re.I)
    else:
        page = PAGE.replace("{html}", html)
    files = {ENTRY: page.encode(), "style.css": css.encode(), "script.js": js.encode()}
    if sum(len(b) for b in files.values()) > MAX_TOTAL:
        raise BundleError("The code is too big.")
    return files


@transaction.atomic
def publish(exercise, built: Built, user=None) -> ActivityBundle:
    """Write the files under a fresh key, then point the activity at them and remove the old version."""
    files = check(built.files)
    old = ActivityBundle.objects.select_for_update().filter(exercise=exercise).first()
    key = new_key()
    for path, data in files.items():
        default_storage.save(f"bundles/{key}/{path}", ContentFile(data))
    manifest = sorted(({"path": p, "size": len(b)} for p, b in files.items()), key=lambda x: (x["path"] != ENTRY, x["path"]))
    fields = dict(key=key, source=built.source, files=manifest, size=sum(len(b) for b in files.values()), code=built.code, updated_by=user)
    if old:
        old_paths = [old.storage_path(f["path"]) for f in old.files]
        for k, v in fields.items():
            setattr(old, k, v)
        old.version += 1
        old.save()
        transaction.on_commit(lambda: [default_storage.delete(p) for p in old_paths if default_storage.exists(p)])
        return old
    return ActivityBundle.objects.create(exercise=exercise, **fields)


def read_text(bundle: ActivityBundle, path: str) -> str:
    with default_storage.open(bundle.storage_path(path)) as f:
        return f.read().decode("utf-8", "replace")


def zip_of(bundle: ActivityBundle) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for f in bundle.files:
            with default_storage.open(bundle.storage_path(f["path"])) as src:
                z.writestr(f["path"], src.read())
    return buf.getvalue()
