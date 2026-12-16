from django.urls import path

from . import paths, views

urlpatterns = [
    path("recs/events/", views.RecEventsView.as_view()),
    path("paths/", paths.MyPaths.as_view()),
    path("paths/<slug:slug>/", paths.MyPath.as_view()),
]
