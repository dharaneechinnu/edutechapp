from django.urls import path

from . import cms_views

urlpatterns = [
    path("links/", cms_views.LinkList.as_view()),
    path("links/reorder/", cms_views.LinkReorder.as_view()),
    path("links/preview/<str:kind>/<uuid:uid>/", cms_views.LinkPreview.as_view()),
    path("links/<int:pk>/", cms_views.LinkDetail.as_view()),
    path("search/", cms_views.SearchView.as_view()),
]
