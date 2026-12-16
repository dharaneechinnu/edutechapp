from django.urls import path

from . import games, views

urlpatterns = [
    path("bundles/<str:key>/", views.serve),
    path("bundles/<str:key>/<path:path>", views.serve),
    path("games/<slug:slug>/leaderboard/", games.LeaderboardView.as_view()),
]
