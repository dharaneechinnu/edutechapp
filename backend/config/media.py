"""Development media server with HTTP Range support.

Django's own `static.serve` always sends the whole file. Video players need byte ranges:
iOS will not play a video without them, and Android cannot seek. In production, media is
served by the web server or storage, which handle ranges; this view is only wired up in DEBUG.
"""

import mimetypes
import os
import re
from pathlib import Path

from django.core.exceptions import SuspiciousFileOperation
from django.http import Http404, HttpResponse, StreamingHttpResponse
from django.utils._os import safe_join
from django.views.static import serve

RANGE = re.compile(r"^bytes=(\d*)-(\d*)$")
CHUNK = 64 * 1024


def _read(path, start, length):
    with open(path, "rb") as f:
        f.seek(start)
        left = length
        while left > 0:
            data = f.read(min(CHUNK, left))
            if not data:
                break
            left -= len(data)
            yield data


def serve_media(request, path, document_root=None):
    """Serve a media file; answer a single `Range: bytes=a-b` with 206 Partial Content."""
    header = request.headers.get("Range", "").strip()
    if not header:
        response = serve(request, path, document_root=document_root)
        response["Accept-Ranges"] = "bytes"
        return response
    try:
        full = Path(safe_join(str(document_root), path))
    except SuspiciousFileOperation as exc:  # the path escapes the media folder
        raise Http404 from exc
    if not full.is_file():
        raise Http404
    size = full.stat().st_size
    match = RANGE.match(header)
    if not match or (match.group(1) == "" and match.group(2) == ""):
        return _unsatisfiable(size)
    first, last = match.groups()
    if first == "":  # bytes=-N: the last N bytes
        start, end = max(0, size - int(last)), size - 1
    else:
        start = int(first)
        end = min(int(last), size - 1) if last else size - 1
    if start >= size or start > end:
        return _unsatisfiable(size)
    length = end - start + 1
    response = StreamingHttpResponse(_read(full, start, length), status=206, content_type=mimetypes.guess_type(full.name)[0] or "application/octet-stream")
    response["Content-Length"] = str(length)
    response["Content-Range"] = f"bytes {start}-{end}/{size}"
    response["Accept-Ranges"] = "bytes"
    response["Last-Modified"] = _http_date(full)
    return response


def _unsatisfiable(size):
    response = HttpResponse(status=416)
    response["Content-Range"] = f"bytes */{size}"
    return response


def _http_date(full):
    from django.utils.http import http_date

    return http_date(os.path.getmtime(full))
