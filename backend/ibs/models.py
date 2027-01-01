from decimal import Decimal

from django.conf import settings
from django.db import models
from django.utils.crypto import get_random_string

USER = settings.AUTH_USER_MODEL
ZERO = Decimal("0")


def link_code():
    return get_random_string(10)


class Campaign(models.Model):
    class Kind(models.TextChoices):
        MULTI_LEVEL = "multi_level", "Multi Level Rebate"
        PL_SHARING = "pl_sharing", "IB P/L Sharing"
        BASIC = "basic", "Basic Rebates"
        BONUS = "bonus", "Bonuses"

    name = models.CharField(max_length=120)
    kind = models.CharField(max_length=12, choices=Kind.choices, default=Kind.MULTI_LEVEL)
    is_default = models.BooleanField(default=False)
    active = models.BooleanField(default=True)
    deleted = models.BooleanField(default=False)
    platforms = models.ManyToManyField("trading.Platform", blank=True)
    groups = models.ManyToManyField("trading.AccountGroup", blank=True)
    account_types = models.ManyToManyField("trading.AccountType", blank=True)
    excluded_clients = models.ManyToManyField("clients.Client", blank=True, related_name="+")
    excluded_accounts = models.ManyToManyField("trading.TradingAccount", blank=True, related_name="+")

    class Meta:
        ordering = ["-id"]

    def __str__(self):
        return self.name


class RebateRule(models.Model):
    class Type(models.TextChoices):
        POINT_LOT = "Point/Lot"
        CURRENCY_LOT = "Currency/Lot"
        PERCENT_DEPOSITS = "Percentage of Deposits on Deposits"
        PERCENT_LOTS = "Percentage of Deposits on Closed Lots"

    class Levels(models.TextChoices):
        L0_TOP = "L0 Top IB"
        L0_DIRECT = "L0 Direct IB"
        LMAX_DIRECT = "L-MAX Direct IB"
        DISTRIBUTED = "Distributed"

    campaign = models.ForeignKey(Campaign, on_delete=models.CASCADE, related_name="rules")
    name = models.CharField(max_length=120)
    type = models.CharField(max_length=40, choices=Type.choices, default=Type.CURRENCY_LOT)
    levels = models.PositiveSmallIntegerField(default=1)
    levels_type = models.CharField(max_length=20, choices=Levels.choices, default=Levels.L0_DIRECT)
    auto_referral = models.BooleanField(default=False)
    currency = models.CharField(max_length=10, default="USD")
    active = models.BooleanField(default=True)
    platforms = models.ManyToManyField("trading.Platform", blank=True)
    groups = models.ManyToManyField("trading.AccountGroup", blank=True)
    account_types = models.ManyToManyField("trading.AccountType", blank=True)
    direct_ibs = models.ManyToManyField("clients.Client", blank=True, related_name="+")
    excluded_clients = models.ManyToManyField("clients.Client", blank=True, related_name="+")
    excluded_accounts = models.ManyToManyField("trading.TradingAccount", blank=True, related_name="+")
    bonus_percent = models.DecimalField(max_digits=6, decimal_places=2, default=ZERO)

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return self.name


class RebateValue(models.Model):
    rule = models.ForeignKey(RebateRule, on_delete=models.CASCADE, related_name="values")
    symbol = models.ForeignKey("trading.Symbol", on_delete=models.CASCADE)
    level = models.PositiveSmallIntegerField(default=0)
    value = models.DecimalField(max_digits=12, decimal_places=4, default=ZERO)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["rule", "symbol", "level"], name="uniq_rule_symbol_level")]


class Rebate(models.Model):
    trade = models.ForeignKey("trading.Trade", null=True, blank=True, on_delete=models.PROTECT, related_name="rebates")
    transaction = models.ForeignKey("funding.Transaction", null=True, blank=True, on_delete=models.PROTECT, related_name="bonuses")
    ib = models.ForeignKey("clients.Client", on_delete=models.PROTECT, related_name="rebates")
    campaign = models.ForeignKey(Campaign, on_delete=models.PROTECT)
    rule = models.ForeignKey(RebateRule, on_delete=models.PROTECT, related_name="rebates")
    level = models.PositiveSmallIntegerField(default=0)
    amount = models.DecimalField(max_digits=18, decimal_places=2)
    currency = models.CharField(max_length=10)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]
        constraints = [
            models.UniqueConstraint(fields=["trade", "ib", "rule", "level"], name="uniq_trade_rebate"),
            models.UniqueConstraint(fields=["transaction", "ib", "rule"], name="uniq_deposit_bonus"),
        ]


class RebateIssue(models.Model):
    trade = models.OneToOneField("trading.Trade", on_delete=models.CASCADE, related_name="rebate_issue")
    ib = models.ForeignKey("clients.Client", null=True, on_delete=models.SET_NULL, related_name="+")
    campaign = models.ForeignKey(Campaign, null=True, on_delete=models.SET_NULL)
    rule = models.ForeignKey(RebateRule, null=True, on_delete=models.SET_NULL)
    error = models.CharField(max_length=255)
    attempt_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-attempt_at"]


class IBLink(models.Model):
    client = models.ForeignKey("clients.Client", on_delete=models.CASCADE, related_name="ib_links")
    name = models.CharField(max_length=120)
    code = models.CharField(max_length=20, unique=True, default=link_code)
    option = models.CharField(max_length=40, default="Registration")
    is_special = models.BooleanField(default=False)
    active = models.BooleanField(default=True)
    kyc_rule = models.ForeignKey("company.KYCRule", null=True, blank=True, on_delete=models.SET_NULL)
    clicks = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]


class SalesLink(models.Model):
    owner = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="sales_links")
    name = models.CharField(max_length=120)
    code = models.CharField(max_length=20, unique=True, default=link_code)
    option = models.CharField(max_length=40, default="Registration")
    active = models.BooleanField(default=True)
    kyc_rule = models.ForeignKey("company.KYCRule", null=True, blank=True, on_delete=models.SET_NULL)
    limits = models.JSONField(default=dict, blank=True)  # {"countries": [...], "cities": [...]}
    clicks = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]


class LinkRegistration(models.Model):
    client = models.OneToOneField("clients.Client", on_delete=models.CASCADE, related_name="link_registration")
    ib_link = models.ForeignKey(IBLink, null=True, blank=True, on_delete=models.CASCADE, related_name="registrations")
    sales_link = models.ForeignKey(SalesLink, null=True, blank=True, on_delete=models.CASCADE, related_name="registrations")
    created_at = models.DateTimeField(auto_now_add=True)
