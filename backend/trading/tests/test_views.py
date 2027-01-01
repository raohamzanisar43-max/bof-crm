from django.core.management import call_command
from rest_framework.test import APITestCase

from accounts.models import User

URLS = [
    "platforms/",
    "platforms/limit/",
    "account-types/",
    "account-type-rules/",
    "account-groups/",
    "symbols/",
    "symbol-markups/",
    "trading-accounts/?linked=1",
    "trading-accounts/totals/",
    "trades/?issues=0",
    "group-requests/",
    "platform-logs/",
    "risk/exposure/",
    "risk/live_pl/",
    "risk/eod_daily/",
    "risk/eod_monthly/",
    "risk/scalpers/",
    "revenue/",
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
