import mimetypes
import re
from pathlib import Path

from django.core.files.storage import default_storage
from django.http import Http404, HttpResponse
from django.views.decorators.clickjacking import xframe_options_exempt
from django.views.decorators.http import require_GET

from .models import ActivityBundle, CustomBundle

SDK_NAME = "__curiomate.js"
SDK = (Path(__file__).parent / "sdk.js").read_bytes()
# Custom bundles (reusable templates from the catalog) get LMSBridge instead of Curiomate.*
LMS_NAME = "__lms.js"
LMS = (Path(__file__).parent / "lms.js").read_bytes()
TYPES = {"js": "text/javascript", "mjs": "text/javascript", "wasm": "application/wasm", "json": "application/json", "svg": "image/svg+xml", "webp": "image/webp", "woff2": "font/woff2", "map": "application/json"}
TEXT = {"html", "htm", "css", "js", "mjs", "json", "txt", "md", "csv", "xml", "svg", "map"}

# Activity files run in a sandbox with their own blank origin: scripts work, but they can't read
# the API's or the CMS's storage, cookies or tokens, even if someone opens the file directly.
POLICY = (
    "sandbox allow-scripts allow-forms allow-modals allow-pointer-lock; "
    "default-src 'self' https: data: blob: 'unsafe-inline' 'unsafe-eval'; "
    "frame-ancestors *"
)


def add_sdk(html: bytes, depth: int, name: str = SDK_NAME) -> bytes:
    """Load the bridge before the activity's own scripts."""
    tag = f'<script src="{"../" * depth}{name}"></script>'.encode()
    m = re.search(rb"<head[^>]*>", html, re.I)
    if m:
        return html[: m.end()] + tag + html[m.end():]
    return tag + html


@require_GET
def sdk(request):
    """The bridge on its own, for the CMS live preview of code that isn't saved yet."""
    r = HttpResponse(SDK, content_type="text/javascript; charset=utf-8")
    r["Access-Control-Allow-Origin"] = "*"
    r["Cache-Control"] = "public, max-age=3600"
    return r


@xframe_options_exempt
@require_GET
def serve(request, key, path=""):
    bundle = ActivityBundle.objects.filter(key=key).only("key", "files").first()
    custom = False
    if not bundle:
        bundle = CustomBundle.objects.filter(key=key).only("key", "files", "manifest").first()
        custom = True
    if not bundle:
        raise Http404
    path = path or (bundle.entry if custom else "index.html")
    if path == SDK_NAME and not custom:
        data, ext = SDK, "js"
    elif path == LMS_NAME and custom:
        data, ext = LMS, "js"
    else:
        if path not in {f["path"] for f in bundle.files}:
            raise Http404
        try:
            with default_storage.open(bundle.storage_path(path)) as f:
                data = f.read()
        except (FileNotFoundError, OSError):
            raise Http404 from None
        ext = path.rsplit(".", 1)[-1].lower()
        if ext in ("html", "htm"):
            data = add_sdk(data, path.count("/"), LMS_NAME if custom else SDK_NAME)
    ctype = TYPES.get(ext) or mimetypes.guess_type(path)[0] or "application/octet-stream"
    if ext in TEXT:
        ctype += "; charset=utf-8"
    r = HttpResponse(data, content_type=ctype)
    r["Content-Security-Policy"] = POLICY
    r["Access-Control-Allow-Origin"] = "*"  # the sandboxed page has origin "null"
    r["Cross-Origin-Resource-Policy"] = "cross-origin"
    r["Cross-Origin-Opener-Policy"] = "unsafe-none"
    r["Referrer-Policy"] = "no-referrer"
    # Every upload gets a new key, so files never change under the same URL.
    r["Cache-Control"] = "public, max-age=604800, immutable"
    return r
