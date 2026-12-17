"""MCP game tools (assist/mcp_tools/game_tools.py): list and check bundles, preview scoring, make a game draft, suggest links."""

from bundles.models import CustomBundle
from content.models import Activity, SectionActivity, Module
from learning.models import ContentLink, ContentMeta, Subject, Topic
from tests.factory import activity
from tests.test_mcp_drafts import Drafts


def bundle(**over):
    manifest = {"id": "sort-it", "version": "1.0.0", "entry": "index.html", "scoring": {"type": "points", "max": 500, "label": "points", "better": "higher", "leaderboard": True}, "payloadSchema": {"required": ["words"]}}
    manifest.update(over.pop("manifest", {}))
    fields = dict(name="Sort it", description="Sort words", manifest_id="sort-it", version="1.0.0", manifest=manifest, files=[{"path": "index.html", "size": 10}, {"path": "main.js", "size": 20}], size=30)
    fields.update(over)
    return CustomBundle.objects.create(**fields)


class Games(Drafts):
    def setUp(self):
        super().setUp()
        self.b = bundle()

    def test_list_shows_scoring_and_what_the_payload_needs(self):
        row = self.ok("game_list_bundles", {})["bundles"][0]
        self.assertEqual((row["id"], row["manifest_id"], row["payload_needs"]), (self.b.id, "sort-it", ["words"]))
        self.assertEqual(row["scoring"]["max"], 500)
        self.assertNotIn("files", row)

    def test_viewers_can_read_bundles(self):
        self.assertTrue(self.ok("game_list_bundles", {}, user=self.viewer)["bundles"])

    def test_check_reports_a_missing_entry_page_and_bad_scoring(self):
        self.assertTrue(self.ok("game_check_bundle", {"bundle": self.b.id})["ok"])
        broken = bundle(manifest_id="broken", manifest={"id": "broken", "entry": "game.html", "scoring": {"type": "points", "max": "lots"}}, description="")
        r = self.ok("game_check_bundle", {"bundle": broken.id})
        self.assertFalse(r["ok"])
        self.assertTrue(any("game.html" in p for p in r["problems"]))
        self.assertTrue(any("scoring.max" in p for p in r["problems"]))
        self.assertTrue(any("description" in n for n in r["notes"]))
        self.assertIn("no bundle", self.err("game_check_bundle", {"bundle": 99999}))

    def test_scoring_preview_in_plain_words(self):
        r = self.ok("game_scoring_preview", {"bundle": self.b.id})
        self.assertIn("0 to 500 points", r["says"])
        self.assertIn("first name and last initial", r["leaderboard"])
        self.assertTrue(r["rank_badges"])
        off = bundle(manifest_id="solo", manifest={"id": "solo", "scoring": {"leaderboard": False}})
        r = self.ok("game_scoring_preview", {"bundle": off.id})
        self.assertEqual((r["rank_badges"], r["leaderboard"]), ([], "No leaderboard for this bundle."))

    def test_a_game_is_made_as_a_draft_after_a_preview(self):
        args = {"title": "Sort the words", "bundle": self.b.id, "payload": {"words": ["a", "b"]}}
        self.assertTrue(self.ok("game_create_draft", args)["dry_run"])
        self.assertFalse(Activity.objects.exists())
        data = self.ok("game_create_draft", {**args, "leaderboard": False, "dry_run": False})
        a = Activity.objects.get()
        self.assertEqual((a.type, a.is_published, a.created_by), ("custom", False, self.editor))
        self.assertEqual((a.custom.bundle, a.custom.payload, a.custom.leaderboard), (self.b, {"words": ["a", "b"]}, False))
        self.assertEqual(data["created"]["item"], f"activity:{a.uid}")

    def test_a_game_needs_a_real_bundle_and_the_payload_the_bundle_asks_for(self):
        self.assertIn("no bundle", self.err("game_create_draft", {"title": "Sort", "bundle": 12345, "dry_run": False}))
        self.assertIn("words", self.err("game_create_draft", {"title": "Sort", "bundle": self.b.id, "payload": {}, "dry_run": False}))
        self.assertFalse(Activity.objects.exists())

    def test_viewers_cannot_create_games(self):
        denied = self.rpc("game_create_draft", {"title": "x", "bundle": self.b.id, "dry_run": False}, user=self.viewer)
        self.assertEqual(denied["error"]["code"], -32602)


class Connect(Drafts):
    def setUp(self):
        super().setUp()
        subject = Subject.objects.create(name="Computer science", slug="cs")
        self.loops = Topic.objects.create(subject=subject, name="Loops", slug="loops")
        self.video = activity("loops-video", "video", "How loops work")
        self.quiz = activity("loops-quiz", "quiz", "Loops quiz", questions=1)
        self.other = activity("tides", "video", "Ocean tides")
        for a in (self.video, self.quiz):
            ContentMeta.objects.create(kind="activity", uid=a.uid, subject=subject, topic=self.loops)

    def test_a_lonely_video_gets_a_practice_quiz_and_its_dead_ends(self):
        r = self.ok("coach_connect_suggestions", {"item": f"activity:{self.video.uid}"})
        self.assertEqual([s["target"] for s in r["suggested_links"]], [f"activity:{self.quiz.uid}"])
        self.assertEqual((r["suggested_links"][0]["relation"], r["suggested_links"][0]["reason"]), ("practice", "same topic: Loops"))
        self.assertEqual(len(r["dead_ends"]), 3)  # not in a section, no next step, nothing links to it

    def test_an_unrelated_item_is_not_suggested(self):
        targets = [s["target"] for s in self.ok("coach_connect_suggestions", {"item": f"activity:{self.video.uid}"})["suggested_links"]]
        self.assertNotIn(f"activity:{self.other.uid}", targets)

    def test_an_existing_link_is_not_suggested_again_and_dead_ends_clear(self):
        ContentLink.objects.create(source_kind="activity", source_uid=self.video.uid, target_kind="activity", target_uid=self.quiz.uid, relation="practice")
        section = Module.objects.create(title="Loops")
        SectionActivity.objects.create(module=section, activity=self.video)
        r = self.ok("coach_connect_suggestions", {"item": f"activity:{self.video.uid}"})
        self.assertEqual(r["suggested_links"], [])
        self.assertEqual(r["dead_ends"], ["Nothing links to this item, so learners only find it by browsing."])

    def test_a_quiz_points_back_to_the_lesson(self):
        r = self.ok("coach_connect_suggestions", {"item": f"activity:{self.quiz.uid}"})
        self.assertEqual(r["suggested_links"][0]["relation"], "alternative")

    def test_unknown_item(self):
        self.assertIn("No activity", self.err("coach_connect_suggestions", {"item": "activity:3f2c0000-0000-0000-0000-000000000000"}))
