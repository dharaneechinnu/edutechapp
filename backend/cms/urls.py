from django.urls import path

from .uploads import MediaUploadView
from rest_framework.routers import DefaultRouter

from security.views import StaffLoginView

from bundles.cms import BundleView
from bundles.custom import CustomBundleCheck, CustomBundleDetail, CustomBundleList, CustomBundleUpload
from ai_providers.cms import ProviderKinds, ProviderViewSet, UsageView
from cohorts.cms import CohortViewSet
from certificates.cms import CertificateViewSet, DesignViewSet, RuleViewSet
from mentor.cms import MentorSettingsView
from messaging.cms import MessageViewSet

from . import staff, views

router = DefaultRouter()
router.register("courses", views.CourseViewSet, basename="cms-course")
router.register("sections", views.SectionViewSet, basename="cms-section")
router.register("reels", views.ReelViewSet, basename="cms-reel")
router.register("exercises", views.ExerciseViewSet, basename="cms-exercise")
router.register("videos", views.VideoViewSet, basename="cms-video")
router.register("notes", views.NoteViewSet, basename="cms-note")
router.register("notifications", views.NotificationViewSet, basename="cms-notification")
router.register("comments", views.CommentViewSet, basename="cms-comment")
router.register("learners", views.LearnerViewSet, basename="cms-learner")
router.register("flags", views.FlagViewSet, basename="cms-flag")
router.register("messages", MessageViewSet, basename="cms-message")
router.register("cohorts", CohortViewSet, basename="cms-cohort")
router.register("ai-providers", ProviderViewSet, basename="cms-ai-provider")
router.register("certificate-designs", DesignViewSet, basename="cms-cert-design")
router.register("certificate-rules", RuleViewSet, basename="cms-cert-rule")
router.register("certificates", CertificateViewSet, basename="cms-certificate")
router.register("languages", views.LanguageViewSet, basename="cms-language")
router.register("auth-events", views.AuthEventViewSet, basename="cms-auth-event")
router.register("staff", staff.StaffViewSet, basename="cms-staff")

urlpatterns = [
    path("auth/login/", StaffLoginView.as_view()),
    path("me/", staff.MeView.as_view()),
    path("me/password/", staff.PasswordView.as_view()),
    path("stats/", views.StatsView.as_view()),
    path("options/", views.Options.as_view()),
    path("uploads/", MediaUploadView.as_view()),
    path("sms/", views.SmsView.as_view()),
    path("exercises/<int:pk>/bundle/", BundleView.as_view()),
    path("custom-bundles/", CustomBundleList.as_view()),
    path("custom-bundles/check/", CustomBundleCheck.as_view()),
    path("custom-bundles/<int:pk>/", CustomBundleDetail.as_view()),
    path("custom-bundles/<int:pk>/upload/", CustomBundleUpload.as_view()),
    path("ai-provider-kinds/", ProviderKinds.as_view()),
    path("ai-usage/", UsageView.as_view()),
    path("mentor/", MentorSettingsView.as_view()),
    *router.urls,
]
