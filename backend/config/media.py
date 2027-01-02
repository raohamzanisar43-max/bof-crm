"""Uploaded files are private. The API hands out signed links that stop working after MEDIA_LINK_SECONDS."""
import mimetypes

from django.conf import settings
from django.core import signing
from django.core.exceptions import SuspiciousFileOperation
from django.core.files.storage import FileSystemStorage, default_storage
from django.http import FileResponse, Http404

SALT = "media-link"
INLINE = {"application/pdf", "image/jpeg", "image/png"}  # anything else is downloaded, never shown by the browser


class SignedMediaStorage(FileSystemStorage):
    def url(self, name):
        return f"{super().url(name)}?key={signing.dumps(str(name).replace(chr(92), '/'), salt=SALT)}"


def serve_media(request, path):
    try:
        if signing.loads(request.GET.get("key", ""), salt=SALT, max_age=settings.MEDIA_LINK_SECONDS) != path:
            raise Http404
        handle = default_storage.open(path, "rb")
    except (signing.BadSignature, SuspiciousFileOperation, OSError):
        raise Http404
    kind = mimetypes.guess_type(path)[0] or "application/octet-stream"
    response = FileResponse(handle, content_type=kind, as_attachment=kind not in INLINE, filename=path.rsplit("/", 1)[-1])
    response["Cache-Control"] = "private, no-store"
    return response
