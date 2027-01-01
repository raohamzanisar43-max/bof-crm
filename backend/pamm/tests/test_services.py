from decimal import Decimal as D

from django.test import SimpleTestCase

from pamm.services import performance_fee


class FeeTests(SimpleTestCase):
    def test_deposits_are_not_profit(self):
        self.assertEqual(performance_fee(D("1000"), D("1600"), D("500"), D("20")), (D("100"), D("20.00")))

    def test_loss_has_no_fee(self):
        self.assertEqual(performance_fee(D("1000"), D("900"), D("0"), D("20")), (D("-100"), D("0.00")))
