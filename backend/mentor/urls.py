from django.urls import path

from . import views

urlpatterns = [
    path("mentor/", views.MentorInfo.as_view()),
    path("mentor/chat/", views.Chat.as_view()),
    path("mentor/conversations/", views.Conversations.as_view()),
    path("mentor/conversations/<int:pk>/", views.ConversationDetail.as_view()),
]
