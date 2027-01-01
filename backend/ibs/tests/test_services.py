from decimal import Decimal as D

from django.core.management import call_command
from django.test import SimpleTestCase, TestCase
from django.utils import timezone

from accounts.models import User
from clients.models import Client
from ibs.models import Campaign, Rebate, RebateIssue, RebateRule, RebateValue
from ibs.services import level_map, process_trade, rebate_amount
from trading.models import AccountType, Symbol, Trade
from trading.services import open_account


class CalculationTests(SimpleTestCase):
    def test_amounts(self):
        self.assertEqual(rebate_amount("Currency/Lot", D("5"), D("0.5")), D("2.50"))
        self.assertEqual(rebate_amount("Point/Lot", D("3"), D("2"), D("100000"), D("0.00001")), D("6.00"))

    def test_levels(self):
        self.assertEqual(level_map(2, 3, "L0 Direct IB"), {0: [0], 1: [1]})
        self.assertEqual(level_map(2, 3, "L0 Top IB"), {1: [0], 0: [1]})
        self.assertEqual(level_map(2, 3, "L-MAX Direct IB"), {0: [2], 1: [1]})
        self.assertEqual(level_map(2, 4, "Distributed"), {0: [0], 1: [1, 2, 3]})
        self.assertEqual(level_map(0, 3, "L0 Direct IB"), {})


class RebateTests(TestCase):
    def setUp(self):
        call_command("seed_crm", verbosity=0)
        user = User.objects.create_superuser("root", password="x")
        campaign = Campaign.objects.get(name="Default Campaign")
        rule = RebateRule.objects.create(campaign=campaign, name="R", levels=1)
        self.ib = Client.objects.create(first_name="I", last_name="B", email="ib@example.com", is_ib=True, ib_campaign=campaign)
        trader = Client.objects.create(first_name="T", last_name="R", email="t@example.com", ib_parent=self.ib)
        account = open_account(trader, AccountType.objects.filter(platform__kind="MT5", is_demo=False).first(), user)
        symbol = Symbol.objects.get(platform=account.platform, name="EURUSD")
        RebateValue.objects.create(rule=rule, symbol=symbol, level=0, value=D("4"))
        now = timezone.now()
        self.trade = Trade.objects.create(account=account, ticket="1", symbol=symbol, side="Buy", lots=D("2"), open_time=now, close_time=now, open_price=1, close_price=1)
        self.open_wallet = lambda: open_account(self.ib, AccountType.objects.get(platform__name="IB Wallet", currency="USD"), user)

    def test_issue_then_reprocess_pays_once(self):
        process_trade(self.trade)
        self.assertEqual(RebateIssue.objects.count(), 1)
        self.assertEqual(Rebate.objects.count(), 0)
        wallet = self.open_wallet()
        process_trade(self.trade)
        process_trade(self.trade)
        wallet.refresh_from_db()
        self.assertEqual(wallet.balance, D("8.00"))
        self.assertEqual((Rebate.objects.count(), RebateIssue.objects.count()), (1, 0))
