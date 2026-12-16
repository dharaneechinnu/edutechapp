from django.urls import path

from . import views

urlpatterns = [
    path("recs/events/", views.RecEventsView.as_view()),
]
