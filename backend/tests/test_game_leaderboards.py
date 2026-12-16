"""Custom bundle games: the manifest's scoring block, best scores, leaderboards, privacy and the flag."""

import shutil

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings

from bundles.models import GameScore
from content.models import Activity
from flags.models import FeatureFlag
from tests import test_custom_bundles as base
from tests.test_custom_bundles import MEDIA, bundle_zip, manifest

POINTS = {"type": "points", "max": 5000, "label": "points"}
URL = "/api/games/words-1/leaderboard/"


@override_settings(MEDIA_ROOT=MEDIA, OTP_DEMO=True)
class GameLeaderboards(TestCase):
    # The catalog tests' helpers, borrowed (subclassing would run those tests a second time).
    # (imported as a module, so the test runner doesn't collect that class here too)
    staff, learner, upload, activity = base.CustomBundleTests.staff, base.CustomBundleTests.learner, base.CustomBundleTests.upload, base.CustomBundleTests.activity

    @classmethod
    def setUpTestData(cls):
        base.CustomBundleTests.setUpTestData.__func__(cls)

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA, ignore_errors=True)

    def setUp(self):
        cache.clear()
        self.cms = self.staff(self.editor)
        flag = FeatureFlag.objects.get(key="game_leaderboards")
        self.seeded_on = flag.enabled
        flag.enabled = True
        flag.save()

    def game(self, scoring=POINTS, **custom):
        b = self.upload(bundle_zip(manifest(scoring=scoring) if scoring is not None else None))
        r = self.activity(b["id"], **custom)
        self.assertEqual(r.status_code, 201, r.data)
        return b

    def play(self, app, points=None, score=100, status="completed"):
        body = {"score": score, "total": 100, "status": status, **({"points": points} if points is not None else {})}
        r = app.post("/api/exercises/words-1/attempts/", body, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        return r.data

    def named(self, phone, name):
        app = self.learner(phone)
        get_user_model().objects.filter(phone=phone).update(name=name)
        return app

    def test_scoring_is_checked_on_upload_and_sent_to_the_app(self):
        bad = self.cms.post("/api/cms/custom-bundles/check/", {"zip": bundle_zip(manifest(scoring={"type": "points"}))}, format="multipart")
        self.assertIn("scoring.max", str(bad.data))
        self.game()
        app = self.learner()
        ex = next(e for e in app.get("/api/bootstrap/").data["exercises"] if e["id"] == "words-1")
        self.assertEqual(ex["custom"]["scoring"], {"type": "points", "max": 5000, "label": "points", "better": "higher", "leaderboard": True})
        self.assertTrue(ex["custom"]["leaderboard"])

    def test_best_score_rank_and_board_with_short_names_only(self):
        self.game()
        asha = self.named("9000000301", "Asha Kumar")
        bala = self.named("9000000302", "Bala")
        first = self.play(asha, points=1200)["game"]
        self.assertEqual((first["best"], first["new_best"], first["rank"], first["players"]), (1200, True, 1, 1))
        self.assertEqual(self.play(bala, points=3000)["game"]["rank"], 1)
        again = self.play(asha, points=900)["game"]  # worse: best stays
        self.assertEqual((again["best"], again["new_best"], again["rank"]), (1200, False, 2))
        self.assertEqual(self.play(asha, points=99999)["game"]["best"], 5000)  # capped at the bundle's max
        board = asha.get(URL).data
        self.assertEqual([(r["rank"], r["name"], r["score"], r["me"]) for r in board["top"]], [(1, "Asha K.", 5000, True), (2, "Bala", 3000, False)])
        self.assertEqual(board["me"]["plays"], 3)
        self.assertNotIn("9000000301", str(board))
        self.assertEqual(asha.get("/api/bootstrap/").data["me"]["gameScores"], {"words-1": 5000})

    def test_lower_is_better_and_unfinished_plays_never_count(self):
        self.game({"type": "points", "max": 600, "label": "seconds", "better": "lower"})
        app = self.learner()
        self.play(app, points=90)
        self.assertEqual(self.play(app, points=60)["game"]["new_best"], True)
        self.assertNotIn("game", self.play(app, points=5, status="abandoned"))
        self.assertEqual(GameScore.objects.get().best, 60)

    def test_percent_games_and_older_apps(self):
        self.game(scoring=None)  # no scoring block: percent
        app = self.learner()
        self.assertEqual(self.play(app, score=80)["game"]["best"], 80)
        # A points game played on an older app (no `points`): XP as before, but no best score.
        b = self.upload(bundle_zip(manifest(id="word-race", scoring=POINTS)))
        aid = Activity.objects.get(slug="words-1").pk
        self.assertEqual(self.cms.patch(f"/api/cms/activities/{aid}/", {"custom": {"bundle": b["id"], "payload": {"words": ["a"]}}}, format="json").status_code, 200)
        GameScore.objects.all().delete()
        self.assertNotIn("game", self.play(app, score=70))
        self.assertFalse(GameScore.objects.exists())

    def test_hidden_students_see_themselves_but_others_do_not(self):
        self.game()
        asha = self.named("9000000301", "Asha")
        bala = self.named("9000000302", "Bala")
        self.play(asha, points=4000)
        self.play(bala, points=100)
        self.assertEqual(asha.patch("/api/me/", {"on_leaderboards": False}, format="json").status_code, 200)
        self.assertEqual([r["name"] for r in bala.get(URL).data["top"]], ["Bala"])
        mine = asha.get(URL).data["me"]
        self.assertEqual((mine["hidden"], mine["rank"], mine["score"]), (True, 1, 4000))

    def test_board_off_by_staff_bundle_or_flag(self):
        self.game(leaderboard=False)
        app = self.learner()
        self.play(app, points=10)
        self.assertEqual(app.get(URL).status_code, 404)
        aid = Activity.objects.get(slug="words-1").pk
        cur = self.cms.get(f"/api/cms/activities/{aid}/").data["custom"]
        self.assertFalse(cur["leaderboard"])
        self.cms.patch(f"/api/cms/activities/{aid}/", {"custom": {"bundle": cur["bundle"], "payload": cur["payload"], "leaderboard": True}}, format="json")
        self.assertEqual(app.get(URL).status_code, 200)
        FeatureFlag.objects.filter(key="game_leaderboards").update(enabled=False)
        cache.clear()
        self.assertEqual(app.get(URL).status_code, 404)
        self.assertEqual(self.client.get(URL).status_code, 401)

    def test_flag_exists_and_starts_off(self):
        self.assertFalse(self.seeded_on)
