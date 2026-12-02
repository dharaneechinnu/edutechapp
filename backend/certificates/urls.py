from django.urls import path

from . import views

urlpatterns = [
    path("certificates/", views.MyCertificates.as_view()),
    path("certificates/<int:pk>/project/", views.SubmitProject.as_view()),
    path("certificates/verify/<str:code>/", views.Verify.as_view()),
]
