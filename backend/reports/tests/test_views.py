from django.core.management import call_command
from rest_framework.test import APITestCase

from accounts.models import User

URLS = [
    "sales-dashboard/",
    "sales-dashboard/money/",
    "sales-dashboard/conversion/",
    "reports/",
    "reports/sources/",
    "notifications/",
    "notifications/center/",
    "table-configs/clients/",
]


class EndpointTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_crm", verbosity=0)
        cls.admin = User.objects.create_superuser("root", password="x")

    def test_every_endpoint_answers(self):
        self.client.force_authenticate(self.admin)
        for url in URLS:
            with self.subTest(url=url):
                self.assertEqual(self.client.get(f"/api/v1/{url}").status_code, 200)

    def test_anonymous_is_rejected(self):
        for url in URLS:
            with self.subTest(url=url):
                self.assertEqual(self.client.get(f"/api/v1/{url}").status_code, 401)
