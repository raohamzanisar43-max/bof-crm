from datetime import timedelta
from decimal import Decimal

from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from accounts.models import User
from clients.models import Client
from trading.models import AccountType, EquitySnapshot, Symbol, Trade
from trading.services import live_pl, open_account


class EquitySnapshotTests(TestCase):
    def setUp(self):
        call_command("seed_crm", verbosity=0)
        user = User.objects.create_superuser("root", password="x")
        owner = Client.objects.create(first_name="A", last_name="B", email="a@example.com")
        kind = AccountType.objects.filter(platform__kind="MT5", is_demo=False).first()
        self.account = open_account(owner, kind, user)
        self.account.balance, self.account.floating_pl = Decimal("100"), Decimal("-10")
        self.account.save()

    def test_one_row_per_day_with_the_latest_figures(self):
        call_command("snapshot_equity", verbosity=0)
        self.account.balance = Decimal("250")
        self.account.save()
        call_command("snapshot_equity", verbosity=0)
        self.assertEqual(list(EquitySnapshot.objects.filter(account=self.account).values_list("equity", flat=True)), [Decimal("240")])

    def test_live_pl_shows_yesterdays_equity_only(self):
        Trade.objects.create(account=self.account, symbol=Symbol.objects.first(), ticket="1", side="Buy", lots=1, open_price=1, profit=-10, open_time=timezone.now())
        self.assertIsNone(live_pl({})[0]["yesterday_equity"])
        EquitySnapshot.objects.create(account=self.account, date=timezone.localdate() - timedelta(days=1), equity=Decimal("95"))
        self.assertEqual(live_pl({})[0]["yesterday_equity"], Decimal("95"))
