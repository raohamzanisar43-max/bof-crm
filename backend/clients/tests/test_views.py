from rest_framework.test import APITestCase

from accounts.models import User
from clients.models import Client


class ClientApiTests(APITestCase):
    def setUp(self):
        self.client.force_authenticate(User.objects.create_superuser("root", password="x"))

    def test_create_filter_and_soft_delete(self):
        created = self.client.post("/api/v1/clients/", {"first_name": "Ann", "last_name": "Lee", "email": "ann@example.com"}, format="json")
        self.assertEqual(created.status_code, 201, created.data)
        self.assertEqual(self.client.get("/api/v1/clients/?names=Ann Lee&names_condition==").data["count"], 1)
        self.assertEqual(self.client.delete(f"/api/v1/clients/{created.data['id']}/").status_code, 204)
        self.assertEqual(self.client.get("/api/v1/clients/").data["count"], 0)
        self.assertEqual(self.client.get("/api/v1/clients/?deleted=include").data["count"], 1)

    def test_state_is_not_writable(self):
        row = Client.objects.create(first_name="A", last_name="B", email="a@example.com", state="Lead")
        self.client.patch(f"/api/v1/clients/{row.pk}/", {"state": "Trader", "verified": True}, format="json")
        row.refresh_from_db()
        self.assertEqual((row.state, row.verified), ("Lead", False))

    def test_clients_outside_your_scope_are_hidden(self):
        row = Client.objects.create(first_name="A", last_name="B", email="a@example.com")
        self.client.force_authenticate(User.objects.create_user("plain", password="x"))
        self.assertIn(self.client.get(f"/api/v1/clients/{row.pk}/").status_code, (403, 404))
