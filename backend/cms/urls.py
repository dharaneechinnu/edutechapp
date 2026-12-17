from django.urls import path

from .uploads import MediaUploadView
from rest_framework.routers import DefaultRouter

from security.views import StaffLoginView

from bundles.custom import CustomBundleCheck, CustomBundleDetail, CustomBundleList, CustomBundleUpload
from ai_providers.cms import ProviderKinds, ProviderViewSet, UsageView
from cohorts.cms import CohortViewSet
from mentor.cms import MentorSettingsView
from messaging.cms import MessageViewSet

from . import coach_views, staff, views
from .find import FindView
from .usage import UsageView as DeleteImpactView

router = DefaultRouter()
router.register("courses", views.CourseViewSet, basename="cms-course")
router.register("sections", views.SectionViewSet, basename="cms-section")
router.register("reels", views.ReelViewSet, basename="cms-reel")
router.register("activities", views.ActivityViewSet, basename="cms-activity")
router.register("notifications", views.NotificationViewSet, basename="cms-notification")
router.register("comments", views.CommentViewSet, basename="cms-comment")
router.register("learners", views.LearnerViewSet, basename="cms-learner")
router.register("flags", views.FlagViewSet, basename="cms-flag")
router.register("messages", MessageViewSet, basename="cms-message")
router.register("cohorts", CohortViewSet, basename="cms-cohort")
router.register("ai-providers", ProviderViewSet, basename="cms-ai-provider")
router.register("languages", views.LanguageViewSet, basename="cms-language")
router.register("auth-events", views.AuthEventViewSet, basename="cms-auth-event")
router.register("staff", staff.StaffViewSet, basename="cms-staff")

urlpatterns = [
    path("auth/login/", StaffLoginView.as_view()),
    path("me/", staff.MeView.as_view()),
    path("me/password/", staff.PasswordView.as_view()),
    path("stats/", views.StatsView.as_view()),
    path("options/", views.Options.as_view()),
    path("quality/", views.QualityView.as_view()),
    path("coach/check/", coach_views.CoachCheckView.as_view()),
    path("nudges/", coach_views.NudgesView.as_view()),
    path("usage/<str:kind>/<int:pk>/", DeleteImpactView.as_view()),
    path("find/<uuid:uid>/", FindView.as_view()),
    path("uploads/", MediaUploadView.as_view()),
    path("sms/", views.SmsView.as_view()),
    path("custom-bundles/", CustomBundleList.as_view()),
    path("custom-bundles/check/", CustomBundleCheck.as_view()),
    path("custom-bundles/<int:pk>/", CustomBundleDetail.as_view()),
    path("custom-bundles/<int:pk>/upload/", CustomBundleUpload.as_view()),
    path("ai-provider-kinds/", ProviderKinds.as_view()),
    path("ai-usage/", UsageView.as_view()),
    path("mentor/", MentorSettingsView.as_view()),
    *router.urls,
]
