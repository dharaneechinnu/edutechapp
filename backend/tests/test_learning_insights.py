"""Connected learning, phase 4: question topics, wrong answers, weak topics, remediation order and the insights API."""

from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.utils import timezone

from cohorts.models import Cohort, CohortMember
from content.models import Question
from engagement.models import Attempt
from learning.models import ContentMeta, RecDaily, RecEvent, Subject, Topic
from learning.weak import weak_topic_ids
from tests.factory import activity
from tests.test_learning_links import LinksBase, ref


class TopicsBase(LinksBase):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        User = get_user_model()
        cls.student = User.objects.create(phone="9000000201", name="Asha")
        cls.subject = Subject.objects.create(name="Computer science", slug="cs")
        cls.loops = Topic.objects.create(subject=cls.subject, name="Loops", slug="loops")
        cls.arrays = Topic.objects.create(subject=cls.subject, name="Arrays", slug="arrays")
        qs = list(cls.quiz.questions.order_by("order"))
        qs[0].topic = cls.loops
        qs[0].save()
        qs[1].topic = cls.arrays
        qs[1].save()
        # Refreshers on "Loops": a stretch item (never offered), a core video and an intro reel (offered first).
        cls.hard = activity("cl-hard", "notes", "Loops deep dive")
        ContentMeta.objects.create(kind="activity", uid=cls.hard.uid, topic=cls.loops, difficulty="stretch")
        ContentMeta.objects.create(kind="activity", uid=cls.video.uid, topic=cls.loops, difficulty="core")
        ContentMeta.objects.create(kind="reel", uid=cls.reel.uid, topic=cls.loops, difficulty="intro")

    def setUp(self):
        cache.clear()

    def attempt(self, answers, user=None):
        r = self.as_(user or self.student).post(f"/api/exercises/{self.quiz.slug}/attempts/", {"answers": answers, "seconds": 30}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        return r


class WrongAnswersAndWeakTopics(TopicsBase):
    def test_attempt_keeps_wrong_positions_and_topics(self):
        self.attempt([1, 0])  # first wrong (Loops), second right
        a = Attempt.objects.get(user=self.student)
        self.assertEqual((a.score, a.wrong, a.wrong_topics), (1, [0], [self.loops.id]))
        self.attempt([0, 0])
        self.assertEqual(Attempt.objects.filter(user=self.student).first().wrong, [])

    def test_app_gets_question_topic_names_and_never_ids(self):
        ex = next(e for e in self.as_(self.student).get("/api/bootstrap/").data["exercises"] if e["id"] == self.quiz.slug)
        self.assertEqual([q["topic"] for q in ex["questions"]], ["Loops", "Arrays"])

    def test_weak_after_two_misses_with_an_intro_refresher_and_cleared_by_a_clean_retry(self):
        self.attempt([1, 0])
        self.assertEqual(weak_topic_ids(self.student), [])  # one miss is normal
        self.attempt([1, 0])
        me = self.as_(self.student).get("/api/bootstrap/").data["me"]
        self.assertEqual(me["weakTopics"], [{"topic": "Loops", "suggestion": {"kind": "reel", "id": self.reel.slug, "title": self.reel.title, "route": f"/reels?start={self.reel.slug}"}}])
        self.attempt([0, 0])
        self.assertEqual(self.as_(self.student).get("/api/bootstrap/").data["me"]["weakTopics"], [])

    def test_old_misses_drop_out_of_the_window(self):
        self.attempt([1, 0])
        self.attempt([1, 0])
        Attempt.objects.update(created=timezone.now() - timedelta(days=20))
        self.assertEqual(weak_topic_ids(self.student), [])

    def test_quiz_with_no_topics_still_grades_as_before(self):
        plain = activity("cl-plain", "quiz", "Plain quiz", questions=1)
        r = self.as_(self.student).post(f"/api/exercises/{plain.slug}/attempts/", {"answers": [1]}, format="json")
        self.assertEqual(r.data["score"], 0)
        self.assertEqual(Attempt.objects.get(exercise=plain).wrong_topics, [])

    def test_cms_saves_a_question_topic(self):
        r = self.as_(self.editor).get(f"/api/cms/activities/{self.quiz.pk}/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["questions"][0]["topic"], self.loops.id)
        qs = r.data["questions"]
        qs[1]["topic"] = self.loops.id
        self.assertEqual(self.as_(self.editor).patch(f"/api/cms/activities/{self.quiz.pk}/", {"questions": qs}, format="json").status_code, 200)
        self.assertEqual(list(Question.objects.filter(exercise=self.quiz).values_list("topic_id", flat=True)), [self.loops.id, self.loops.id])


class Insights(TopicsBase):
    URL = "/api/cms/insights/connected/"

    def test_totals_links_low_engagement_and_roles(self):
        link = self.link(ref("reel", self.reel), ref("activity", self.quiz), "practice").data
        RecDaily.objects.create(date=timezone.localdate(), link_id=link["id"], surface="reel", shown=40)
        RecEvent.objects.create(user=self.student, link_id=link["id"], surface="reel", event="opened")
        d = self.as_(self.viewer).get(self.URL + "?days=7").data
        self.assertEqual((d["totals"]["shown"], d["totals"]["opened"], d["totals"]["ctr"]), (40, 1, 0.025))
        self.assertEqual(d["links"][0]["target"]["title"], "Loops quiz")
        self.assertEqual([x["id"] for x in d["low"]], [link["id"]])  # 1 in 40 opened
        self.assertEqual(self.as_(self.student).get(self.URL).status_code, 403)

    def test_hard_topics_hide_small_groups_and_name_nobody(self):
        User = get_user_model()
        self.attempt([1, 0])
        self.attempt([1, 0], User.objects.create(phone="9000000202", name="B"))
        self.assertEqual(self.as_(self.viewer).get(self.URL).data["topics"], [])  # 2 learners: hidden
        self.attempt([1, 1], User.objects.create(phone="9000000203", name="C"))
        cache.clear()
        topics = self.as_(self.viewer).get(self.URL).data["topics"]
        self.assertEqual(topics, [{"topic": "Loops", "misses": 3, "learners": 3}])
        self.assertNotIn("Asha", str(topics))

    def test_cohort_filter_and_path_completion(self):
        cohort = Cohort.objects.create(name="Jan", course=self.course, starts_on=date(2026, 1, 1), ends_on=date(2027, 1, 1))
        CohortMember.objects.create(cohort=cohort, user=self.student)
        p = self.as_(self.editor).post("/api/cms/paths/", {"title": "Loops path", "steps": [{"item": f"activity:{self.quiz.uid}"}]}, format="json").data
        self.as_(self.editor).patch(f"/api/cms/paths/{p['id']}/", {"is_published": True}, format="json")
        self.as_(self.editor).post(f"/api/cms/paths/{p['id']}/assign/", {"cohort": cohort.id}, format="json")
        self.attempt([0, 0])
        d = self.as_(self.viewer).get(self.URL + f"?cohort={cohort.id}").data
        self.assertEqual(d["paths"], [{"id": p["id"], "title": "Loops path", "learners": 1, "started": 1, "completed": 1, "sampled": False}])
        self.assertTrue(d["shown_all"])
        self.assertIsNone(d["totals"]["ctr"])
