from django.urls import path

from . import cms_views, insights, paths, taxonomy

urlpatterns = [
    path("links/", cms_views.LinkList.as_view()),
    path("links/reorder/", cms_views.LinkReorder.as_view()),
    path("links/preview/<str:kind>/<uuid:uid>/", cms_views.LinkPreview.as_view()),
    path("links/<int:pk>/", cms_views.LinkDetail.as_view()),
    path("search/", cms_views.SearchView.as_view()),
    path("taxonomy/", taxonomy.TaxonomyView.as_view()),
    path("subjects/", taxonomy.SubjectList.as_view()),
    path("subjects/<int:pk>/", taxonomy.SubjectDetail.as_view()),
    path("topics/", taxonomy.TopicList.as_view()),
    path("topics/<int:pk>/", taxonomy.TopicDetail.as_view()),
    path("tags/", taxonomy.TagList.as_view()),
    path("tags/<int:pk>/", taxonomy.TagDetail.as_view()),
    path("meta/<str:kind>/<uuid:uid>/", taxonomy.MetaView.as_view()),
    path("insights/connected/", insights.ConnectedInsightsView.as_view()),
    path("paths/", paths.PathList.as_view()),
    path("paths/<int:pk>/", paths.PathDetail.as_view()),
    path("paths/<int:pk>/assign/", paths.PathAssign.as_view()),
    path("paths/<int:pk>/assign/<int:aid>/", paths.PathUnassign.as_view()),
]
