from django.urls import path

from . import views

urlpatterns = [
    path("cohorts/", views.MyCohorts.as_view()),
    path("cohorts/join/", views.Join.as_view()),
    path("cohorts/<int:pk>/", views.Detail.as_view()),
    path("cohorts/<int:pk>/leave/", views.Leave.as_view()),
]
