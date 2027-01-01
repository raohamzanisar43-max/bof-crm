from django.core.management import call_command
from django.test import TestCase
from rest_framework.exceptions import ValidationError

from accounts.models import User
from clients.models import Client
from trading.models import AccountType, AccountTypeRule
from trading.services import change_leverage, duplicate_account_type, open_account, unlink_account


class AccountTests(TestCase):
    def setUp(self):
        call_command("seed_crm", verbosity=0)
        self.user = User.objects.create_superuser("root", password="x")
        self.owner = Client.objects.create(first_name="A", last_name="B", email="a@example.com")
        self.kind = AccountType.objects.filter(platform__kind="MT5", is_demo=False).first()

    def test_rule_limits_number_and_leverage(self):
        AccountTypeRule.objects.create(account_type=self.kind, name="R", allowed_accounts=1, leverages=[100, 200])
        with self.assertRaises(ValidationError):
            open_account(self.owner, self.kind, self.user, leverage=500)
        open_account(self.owner, self.kind, self.user, leverage=200)
        with self.assertRaises(ValidationError):
            open_account(self.owner, self.kind, self.user, leverage=200)

    def test_logins_are_unique_and_leverage_is_checked(self):
        one, two = open_account(self.owner, self.kind, self.user), open_account(self.owner, self.kind, self.user)
        self.assertNotEqual(one.login, two.login)
        for bad in ("x", 0, 99999):
            with self.assertRaises(ValidationError):
                change_leverage(one, bad, self.user)

    def test_duplicate_and_unlink(self):
        AccountTypeRule.objects.create(account_type=self.kind, name="R")
        original = self.kind.pk
        copy = duplicate_account_type(self.kind, "Copy", self.user)
        self.assertNotEqual(copy.pk, original)
        self.assertEqual(copy.rules.count(), 1)
        account = open_account(self.owner, AccountType.objects.get(pk=original), self.user)
        unlink_account(account, self.user)
        self.assertIsNone(account.client)
