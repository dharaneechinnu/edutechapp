from django.urls import path

from . import views

urlpatterns = [
    path("assist/suggest/", views.SuggestView.as_view()),
    path("assist/suggestions/", views.SuggestionList.as_view()),
    path("assist/suggestions/<int:pk>/accept/", views.SuggestionDecide.as_view(), {"action": "accept"}),
    path("assist/suggestions/<int:pk>/reject/", views.SuggestionDecide.as_view(), {"action": "reject"}),
]
