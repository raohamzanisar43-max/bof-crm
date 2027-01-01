from django.core.management import call_command
from rest_framework.test import APITestCase

from accounts.models import User


class CompanyApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_crm", verbosity=0)
        cls.admin = User.objects.create_superuser("root", password="x")

    def test_lookups_and_settings(self):
        self.client.force_authenticate(self.admin)
        data = self.client.get("/api/v1/lookups/").data
        self.assertEqual(len(data["transaction_types"]), 19)
        self.assertEqual(self.client.patch("/api/v1/settings/", {"session_life_time": 600}, format="json").data["session_life_time"], 600)

    def test_seed_can_run_twice(self):
        call_command("seed_crm", verbosity=0)

    def test_settings_need_permission(self):
        self.client.force_authenticate(User.objects.create_user("plain", password="x"))
        self.assertEqual(self.client.get("/api/v1/settings/").status_code, 403)
