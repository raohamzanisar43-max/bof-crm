from django.core.management import call_command
from rest_framework.test import APITestCase

from accounts.models import User
from clients.models import Client
from funding.models import TransactionType
from trading.models import AccountType
from trading.services import open_account


class TransactionApiTests(APITestCase):
    def setUp(self):
        call_command("seed_crm", verbosity=0)
        user = User.objects.create_superuser("root", password="x")
        self.client.force_authenticate(user)
        self.owner = Client.objects.create(first_name="A", last_name="B", email="a@example.com")
        self.wallet = open_account(self.owner, AccountType.objects.get(platform__name="Wallet", currency="USD"), user)

    def post(self, amount):
        kind = TransactionType.objects.get(name="Deposit as Payment")
        return self.client.post("/api/v1/transactions/", {"type": kind.pk, "client": self.owner.pk, "to_account": self.wallet.pk, "amount_requested": amount}, format="json")

    def test_create_then_cancel(self):
        self.assertEqual(self.post("-5").status_code, 400)
        row = self.post("50.00")
        self.assertEqual(row.status_code, 201, row.data)
        self.assertEqual(self.client.post(f"/api/v1/transactions/{row.data['id']}/cancel/").data["status"], "Cancelled")
        self.wallet.refresh_from_db()
        self.assertEqual(self.wallet.balance, 0)
