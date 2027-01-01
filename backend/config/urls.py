from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path, re_path
from django.views.static import serve

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/", include("api.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)

# Production only: every other path is a React route, so return the app shell.
if getattr(settings, "FRONTEND_DIR", None):
    urlpatterns += [
        re_path(r"^(?!api/|admin/|static/|media/|assets/).*$", serve,
                {"path": "index.html", "document_root": settings.FRONTEND_DIR}),
    ]
