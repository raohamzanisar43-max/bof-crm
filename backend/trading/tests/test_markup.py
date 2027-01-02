from decimal import Decimal

from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from trading.models import AccountGroup, Platform, Symbol, SymbolMarkup


class BulkMarkupTests(TestCase):
    def setUp(self):
        call_command("seed_crm", verbosity=0)
        self.api = APIClient()
        self.api.force_authenticate(User.objects.create_superuser("root", password="x"))
        platform = Platform.objects.filter(kind="MT5").first()
        symbol = Symbol.objects.filter(platform=platform).first()
        self.groups = list(AccountGroup.objects.filter(platform=platform)[:2])
        for group in self.groups:
            SymbolMarkup.objects.update_or_create(symbol=symbol, group=group, defaults={"markup_value": 1, "pip_cost": 2})

    def bulk(self, **data):
        return self.api.post("/api/v1/symbol-markups/bulk/", data, format="json")

    def values(self):
        return [tuple(SymbolMarkup.objects.filter(group=g).values_list("markup_value", "pip_cost").get()) for g in self.groups]

    def test_group_changes_only_that_group_and_keeps_pip_cost(self):
        self.assertEqual(self.bulk(markup_value="5", group=self.groups[0].pk).data, {"updated": 1})
        self.assertEqual(self.values(), [(Decimal("5"), Decimal("2")), (Decimal("1"), Decimal("2"))])

    def test_all_changes_every_row(self):
        self.bulk(markup_value="3", pip_cost="4", all=True)
        self.assertEqual(self.values(), [(Decimal("3"), Decimal("4"))] * 2)

    def test_a_target_and_a_number_are_required(self):
        self.assertEqual(self.bulk(markup_value="3").status_code, 400)
        self.assertEqual(self.bulk(markup_value="NaN", all=True).status_code, 400)
        self.assertEqual(self.values(), [(Decimal("1"), Decimal("2"))] * 2)
