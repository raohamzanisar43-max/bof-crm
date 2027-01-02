from django.conf import settings
from django.contrib import admin
from django.urls import include, path, re_path
from django.views.static import serve

from .media import serve_media

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/", include("api.urls")),
    path("media/<path:path>", serve_media),  # signed links only, in every environment
]

# Production only: every other path is a React route, so return the app shell.
if getattr(settings, "FRONTEND_DIR", None):
    urlpatterns += [
        re_path(r"^(?!api/|admin/|static/|media/|assets/).*$", serve,
                {"path": "index.html", "document_root": settings.FRONTEND_DIR}),
    ]
