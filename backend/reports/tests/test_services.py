from django.test import TestCase
from rest_framework.exceptions import PermissionDenied, ValidationError

from accounts.models import User
from clients.models import Client
from reports.services import run_widget


class WidgetTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_superuser("root", password="x")
        for index, state in enumerate(("Lead", "Lead", "IB")):
            Client.objects.create(first_name=f"C{index}", last_name="X", email=f"c{index}@example.com", state=state)

    def test_group_count(self):
        rows = run_widget(self.user, {"source": "clients", "aggregate": "count", "value": "id", "group": "state"})["rows"]
        self.assertEqual(rows[0], {"label": "Lead", "value": 2})

    def test_only_listed_fields_can_be_read(self):
        with self.assertRaises(ValidationError):
            run_widget(self.user, {"source": "clients", "columns": ["portal_password"]})

    def test_data_permission(self):
        with self.assertRaises(PermissionDenied):
            run_widget(User.objects.create_user("plain", password="x"), {"source": "clients"})
