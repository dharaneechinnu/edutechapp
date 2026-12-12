"""The development media view answers byte ranges, so reel videos play and seek on phones."""

import tempfile
from pathlib import Path

from django.http import Http404
from django.test import RequestFactory, SimpleTestCase

from config.media import serve_media


class MediaRangeTests(SimpleTestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.root = Path(self.dir.name)
        (self.root / "reels").mkdir()
        self.data = bytes(range(256)) * 40  # 10240 bytes
        (self.root / "reels" / "clip.mp4").write_bytes(self.data)
        self.rf = RequestFactory()

    def tearDown(self):
        self.dir.cleanup()

    def get(self, rng=None, path="reels/clip.mp4"):
        headers = {"Range": rng} if rng else {}
        return serve_media(self.rf.get(f"/media/{path}", headers=headers), path, document_root=str(self.root))

    def body(self, response):
        return b"".join(response.streaming_content)

    def test_whole_file_without_range(self):
        r = self.get()
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r["Accept-Ranges"], "bytes")
        self.assertEqual(self.body(r), self.data)

    def test_closed_range(self):
        r = self.get("bytes=100-199")
        self.assertEqual(r.status_code, 206)
        self.assertEqual(r["Content-Range"], "bytes 100-199/10240")
        self.assertEqual(r["Content-Length"], "100")
        self.assertEqual(r["Content-Type"], "video/mp4")
        self.assertEqual(self.body(r), self.data[100:200])

    def test_open_range_and_suffix(self):
        r = self.get("bytes=10000-")
        self.assertEqual((r.status_code, r["Content-Range"]), (206, "bytes 10000-10239/10240"))
        self.assertEqual(self.body(r), self.data[10000:])
        r = self.get("bytes=-40")
        self.assertEqual(r["Content-Range"], "bytes 10200-10239/10240")
        self.assertEqual(self.body(r), self.data[-40:])

    def test_end_past_size_is_clamped(self):
        r = self.get("bytes=10200-99999")
        self.assertEqual(r["Content-Range"], "bytes 10200-10239/10240")

    def test_unsatisfiable(self):
        for rng in ["bytes=20000-", "bytes=500-100", "bytes=-", "items=0-5"]:
            r = self.get(rng)
            self.assertEqual(r.status_code, 416, rng)
            self.assertEqual(r["Content-Range"], "bytes */10240")

    def test_path_outside_media_is_refused(self):
        with self.assertRaises(Http404):
            self.get("bytes=0-10", path="../secret.txt")
        with self.assertRaises(Http404):
            self.get("bytes=0-10", path="reels/missing.mp4")
