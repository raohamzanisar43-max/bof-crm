import shutil
import tempfile

from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.http import HttpResponse
from django.test import RequestFactory, SimpleTestCase, override_settings

from .middleware import ClientIPMiddleware


class ClientIPTests(SimpleTestCase):
    def address(self, **headers):
        request = RequestFactory().get("/", REMOTE_ADDR="172.18.0.1", **headers)
        ClientIPMiddleware(lambda r: HttpResponse())(request)
        return request.META["REMOTE_ADDR"]

    @override_settings(CLIENT_IP_HEADER="")
    def test_header_is_ignored_unless_configured(self):
        self.assertEqual(self.address(HTTP_X_REAL_IP="203.0.113.9"), "172.18.0.1")

    @override_settings(CLIENT_IP_HEADER="X-Real-IP")
    def test_configured_header_gives_the_visitor_address(self):
        self.assertEqual(self.address(HTTP_X_REAL_IP="203.0.113.9"), "203.0.113.9")
        self.assertEqual(self.address(HTTP_X_REAL_IP="not-an-address"), "172.18.0.1")


class MediaLinkTests(SimpleTestCase):
    def setUp(self):
        folder = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, folder, ignore_errors=True)
        override = override_settings(MEDIA_ROOT=folder)
        override.enable()
        self.addCleanup(override.disable)
        self.name = default_storage.save("documents/my passport.pdf", ContentFile(b"%PDF-1.4"))
        self.other = default_storage.save("documents/other.pdf", ContentFile(b"%PDF-1.4"))

    def test_signed_link_opens_the_file(self):
        response = self.client.get(default_storage.url(self.name))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(b"".join(response.streaming_content), b"%PDF-1.4")

    def test_without_a_valid_key_there_is_nothing(self):
        url = default_storage.url(self.name)
        path, key = url.split("?key=")
        self.assertEqual(self.client.get(path).status_code, 404)
        self.assertEqual(self.client.get(f"{path}?key={key}x").status_code, 404)
        self.assertEqual(self.client.get(f"/media/{self.other}?key={key}").status_code, 404)

    def test_link_expires(self):
        url = default_storage.url(self.name)
        with override_settings(MEDIA_LINK_SECONDS=-1):
            self.assertEqual(self.client.get(url).status_code, 404)
