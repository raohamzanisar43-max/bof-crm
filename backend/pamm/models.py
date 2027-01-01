from decimal import Decimal

from django.conf import settings
from django.db import models

ZERO = Decimal("0")


class PammLink(models.Model):
    trader_account = models.ForeignKey("trading.TradingAccount", on_delete=models.PROTECT, related_name="investor_links")
    investor_account = models.ForeignKey("trading.TradingAccount", on_delete=models.PROTECT, related_name="pamm_links")
    factor = models.DecimalField(max_digits=9, decimal_places=6, default=ZERO)
    performance_fee = models.DecimalField(max_digits=5, decimal_places=2, default=ZERO)
    active = models.BooleanField(default=True)
    linked_at = models.DateTimeField(auto_now_add=True)
    unlinked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-id"]
        constraints = [
            models.UniqueConstraint(fields=["investor_account"], condition=models.Q(active=True), name="one_active_link_per_investor")
        ]


class PammPeriod(models.Model):
    """One investor's result between two fee dates."""

    link = models.ForeignKey(PammLink, on_delete=models.PROTECT, related_name="periods")
    start_date = models.DateTimeField()
    end_date = models.DateTimeField(null=True, blank=True)
    start_equity = models.DecimalField(max_digits=18, decimal_places=2, default=ZERO)
    end_equity = models.DecimalField(max_digits=18, decimal_places=2, null=True, blank=True)
    net_funding = models.DecimalField(max_digits=18, decimal_places=2, default=ZERO)
    commission = models.DecimalField(max_digits=18, decimal_places=2, default=ZERO)
    swaps = models.DecimalField(max_digits=18, decimal_places=2, default=ZERO)
    fee_percent = models.DecimalField(max_digits=5, decimal_places=2, default=ZERO)
    fee = models.DecimalField(max_digits=18, decimal_places=2, default=ZERO)
    processed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)

    class Meta:
        ordering = ["-id"]
        constraints = [models.UniqueConstraint(fields=["link"], condition=models.Q(end_date=None), name="one_open_period_per_link")]
