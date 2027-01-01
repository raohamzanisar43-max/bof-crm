from decimal import Decimal

from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.exceptions import ValidationError

from accounts.models import User
from clients.models import Client
from funding.models import TransactionType
from funding.services import create_transaction
from tasks.models import Task
from tasks.services import set_status
from trading.models import AccountType
from trading.services import available_to_withdraw, open_account


class MoneyTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_crm", verbosity=0)
        cls.user = User.objects.create_superuser("root", password="x")
        cls.owner = Client.objects.create(first_name="A", last_name="B", email="a@example.com")
        cls.wallet = open_account(cls.owner, AccountType.objects.get(platform__name="Wallet", currency="USD"), cls.user)
        cls.second = open_account(cls.owner, AccountType.objects.get(platform__name="IB Wallet", currency="USD"), cls.user)

    def request(self, name, amount, **accounts):
        return create_transaction(self.user, type=TransactionType.objects.get(name=name), client=self.owner, amount_requested=Decimal(amount), **accounts)

    def approve(self, row):
        set_status(row.task_id, Task.Status.APPROVED, self.user, silent=True)
        self.wallet.refresh_from_db()
        self.second.refresh_from_db()

    def test_money_moves_only_on_approval_and_only_once(self):
        row = self.request("Deposit as Payment", "100.00", to_account=self.wallet)
        self.wallet.refresh_from_db()
        self.assertEqual(self.wallet.balance, 0)
        self.approve(row)
        self.assertEqual(self.wallet.balance, Decimal("100.00"))
        with self.assertRaises(ValidationError):
            self.approve(row)
        self.owner.refresh_from_db()
        self.assertEqual(self.owner.client_status, "Funded")

    def test_pending_withdrawals_reserve_funds(self):
        self.approve(self.request("Deposit as Payment", "100", to_account=self.wallet))
        first = self.request("Withdraw", "80", from_account=self.wallet)
        self.assertEqual(available_to_withdraw(self.wallet), Decimal("20"))
        with self.assertRaises(ValidationError):
            self.request("Withdraw", "30", from_account=self.wallet)
        self.approve(first)
        self.assertEqual(self.wallet.balance, Decimal("20"))

    def test_settle_checks_funds_again(self):
        self.approve(self.request("Deposit as Payment", "100", to_account=self.wallet))
        row = self.request("Withdraw", "80", from_account=self.wallet)
        type(self.wallet).objects.filter(pk=self.wallet.pk).update(balance=Decimal("50"))
        with self.assertRaises(ValidationError):
            self.approve(row)
        self.assertEqual(Task.objects.get(pk=row.task_id).status, Task.Status.IN_PROGRESS)

    def test_transfer_moves_both_sides(self):
        self.approve(self.request("Deposit as Payment", "100", to_account=self.wallet))
        self.approve(self.request("Transfer from Wallet to Account", "40", from_account=self.wallet, to_account=self.second))
        self.assertEqual((self.wallet.balance, self.second.balance), (Decimal("60"), Decimal("40")))

    @override_settings(TRADING_GATEWAY="trading.services.UnconfiguredGateway")
    def test_production_refuses_external_platforms_without_a_connector(self):
        with self.assertRaises(ValidationError):
            open_account(self.owner, AccountType.objects.filter(platform__kind="MT5", is_demo=False).first(), self.user)
