from django.urls import path

from . import views

urlpatterns = [
    path("bundles/<str:key>/", views.serve),
    path("bundles/<str:key>/<path:path>", views.serve),
]
