from django.urls import path

from . import views

urlpatterns = [
    path("bootstrap/", views.Bootstrap.as_view()),
    path("courses/", views.CourseList.as_view()),
    path("courses/<slug:slug>/", views.CourseDetail.as_view()),
    path("reels/", views.ReelList.as_view()),
    path("reels/<slug:slug>/", views.ReelDetail.as_view()),
    path("videos/", views.VideoList.as_view()),
    path("notes/", views.NoteList.as_view()),
    path("notes/<slug:slug>/", views.NoteDetail.as_view()),
    path("exercises/", views.ExerciseList.as_view()),
    path("exercises/<slug:slug>/", views.ExerciseDetail.as_view()),
]
