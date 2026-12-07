from django.urls import path

from . import views

urlpatterns = [
    path("reels/<slug:slug>/like/", views.LikeView.as_view()),
    path("reels/<slug:slug>/share/", views.ShareView.as_view()),
    path("reels/<slug:slug>/quiz/", views.QuizView.as_view()),
    path("reels/<slug:slug>/view/", views.ReelViewView.as_view()),
    path("reels/<slug:slug>/comments/", views.CommentList.as_view()),
    path("comments/<int:pk>/", views.CommentDelete.as_view()),
    path("saved/", views.SaveView.as_view()),
    path("notes/<slug:slug>/read/", views.NoteReadView.as_view()),
    path("videos/<slug:slug>/progress/", views.VideoProgressView.as_view()),
    path("lessons/<int:pk>/done/", views.LessonDoneView.as_view()),
    path("exercises/<slug:slug>/attempts/", views.AttemptView.as_view()),
    path("notifications/read/", views.NotificationReadView.as_view()),
]
