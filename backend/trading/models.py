from decimal import Decimal

from django.conf import settings
from django.db import models

USER = settings.AUTH_USER_MODEL
ZERO = Decimal("0")


def money(**kwargs):
    return models.DecimalField(max_digits=18, decimal_places=2, default=ZERO, **kwargs)


class Platform(models.Model):
    class Kind(models.TextChoices):
        MT4 = "MT4"
        MT5 = "MT5"
        WALLET = "Wallet"
        IB_WALLET = "IB Wallet"
        PAMM = "PAMM"

    name = models.CharField(max_length=100, unique=True)
    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.MT5)
    enabled = models.BooleanField(default=True)
    socket_enabled = models.BooleanField(default=False)
    last_active = models.DateTimeField(null=True, blank=True)
    portal_ordering = models.PositiveIntegerField(default=0)
    is_pamm = models.BooleanField(default=False)
    pamm_processing_time = models.CharField(max_length=20, blank=True)  # Weekly | Monthly | On Unlink
    pamm_investor_linking = models.CharField(max_length=20, blank=True)  # Ops Task | Popup List | Off

    class Meta:
        ordering = ["portal_ordering", "id"]

    @property
    def is_external(self):
        return self.kind in (self.Kind.MT4, self.Kind.MT5)

    def __str__(self):
        return self.name


class AccountType(models.Model):
    platform = models.ForeignKey(Platform, on_delete=models.CASCADE, related_name="account_types")
    name = models.CharField(max_length=80)
    currency = models.CharField(max_length=10, default="USD")
    is_demo = models.BooleanField(default=False)
    show_in_portal = models.BooleanField(default=True)
    enabled = models.BooleanField(default=True)
    portal_ordering = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["portal_ordering", "id"]

    def __str__(self):
        return self.name


class AccountGroup(models.Model):
    platform = models.ForeignKey(Platform, on_delete=models.CASCADE, related_name="groups")
    name = models.CharField(max_length=80)
    currency = models.CharField(max_length=10, default="USD")
    swap_free = models.BooleanField(default=False)
    account_type = models.ForeignKey(AccountType, null=True, blank=True, on_delete=models.SET_NULL, related_name="groups")
    swap_add_on = models.DecimalField(max_digits=8, decimal_places=2, default=ZERO)
    portal_ordering = models.PositiveIntegerField(default=0)
    enabled = models.BooleanField(default=True)
    edited_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL)
    edited_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["portal_ordering", "id"]
        constraints = [models.UniqueConstraint(fields=["platform", "name"], name="uniq_platform_group")]

    def __str__(self):
        return self.name


class AccountTypeRule(models.Model):
    account_type = models.ForeignKey(AccountType, on_delete=models.CASCADE, related_name="rules")
    name = models.CharField(max_length=100)
    default_group = models.ForeignKey(AccountGroup, null=True, blank=True, on_delete=models.SET_NULL)
    opening_strategy = models.CharField(max_length=60, default="Auto Approve")  # or "Operations Task"
    allowed_accounts = models.PositiveIntegerField(default=0)  # 0 = no limit
    connected_pamm_platform = models.ForeignKey(Platform, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    performance_fee = models.DecimalField(max_digits=5, decimal_places=2, default=ZERO)
    is_paid = models.BooleanField(default=False)
    paid_amount = money()
    regions = models.JSONField(default=list, blank=True)
    countries = models.ManyToManyField("company.Country", blank=True)
    kyc_rules = models.ManyToManyField("company.KYCRule", blank=True)
    leverages = models.JSONField(default=list, blank=True)
    leverage_names = models.JSONField(default=dict, blank=True)
    default_leverage = models.PositiveIntegerField(default=100)
    leverage_strategy = models.CharField(max_length=60, default="Operations Task")
    disclosure_enabled = models.BooleanField(default=False)
    disclosure_kind = models.CharField(max_length=12, blank=True)  # Text | Attachment | Link
    disclosure_text = models.TextField(blank=True)
    disclosure_link = models.URLField(blank=True)
    min_deposit = money()
    commission = models.CharField(max_length=40, blank=True)
    spread = models.CharField(max_length=40, blank=True)
    contract_size = models.CharField(max_length=40, blank=True)
    description = models.TextField(blank=True)
    enabled = models.BooleanField(default=True)

    def __str__(self):
        return self.name


class Symbol(models.Model):
    platform = models.ForeignKey(Platform, on_delete=models.CASCADE, related_name="symbols")
    name = models.CharField(max_length=40)
    category = models.CharField(max_length=20, default="FOREX")  # FOREX | CFD | METAL | STOCKS
    description = models.CharField(max_length=150, blank=True)
    contract_size = models.DecimalField(max_digits=18, decimal_places=4, default=Decimal("100000"))
    override_contract = models.DecimalField(max_digits=18, decimal_places=4, null=True, blank=True)
    point = models.DecimalField(max_digits=12, decimal_places=8, default=Decimal("0.00001"))

    class Meta:
        ordering = ["name"]
        constraints = [models.UniqueConstraint(fields=["platform", "name"], name="uniq_platform_symbol")]

    def __str__(self):
        return self.name


class SymbolMarkup(models.Model):
    symbol = models.ForeignKey(Symbol, on_delete=models.CASCADE)
    group = models.ForeignKey(AccountGroup, on_delete=models.CASCADE)
    markup_value = models.DecimalField(max_digits=12, decimal_places=5, default=ZERO)
    pip_cost = models.DecimalField(max_digits=12, decimal_places=5, default=ZERO)
    edited_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["symbol", "group"], name="uniq_symbol_group_markup")]


class TradingAccount(models.Model):
    class Book(models.TextChoices):
        A = "A"
        B = "B"

    class Role(models.TextChoices):
        CLIENT = "client"
        CLEARING = "clearing"
        COMPANY = "company"

    client = models.ForeignKey("clients.Client", null=True, blank=True, on_delete=models.PROTECT, related_name="accounts")
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.CLIENT)
    login = models.CharField(max_length=30)
    platform = models.ForeignKey(Platform, on_delete=models.PROTECT, related_name="accounts")
    account_type = models.ForeignKey(AccountType, null=True, blank=True, on_delete=models.PROTECT)
    group = models.ForeignKey(AccountGroup, null=True, blank=True, on_delete=models.PROTECT)
    rule = models.ForeignKey(AccountTypeRule, null=True, blank=True, on_delete=models.SET_NULL)
    book = models.CharField(max_length=1, choices=Book.choices, default=Book.B)
    is_demo = models.BooleanField(default=False)
    leverage = models.PositiveIntegerField(default=100)
    currency = models.CharField(max_length=10, default="USD")
    balance = money()
    credit = money()
    margin = money()
    floating_pl = money()
    read_only = models.BooleanField(default=False)
    enabled = models.BooleanField(default=True)
    is_pamm_trader = models.BooleanField(default=False)
    note = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]
        constraints = [models.UniqueConstraint(fields=["platform", "login"], name="uniq_platform_login")]

    @property
    def equity(self):
        return self.balance + self.credit + self.floating_pl

    @property
    def real_equity(self):
        return self.balance + self.floating_pl

    @property
    def margin_free(self):
        return self.equity - self.margin

    @property
    def margin_level(self):
        return round(self.equity / self.margin * 100, 2) if self.margin else ZERO

    def __str__(self):
        return f"{self.platform.name} {self.login}"


class Trade(models.Model):
    class Side(models.TextChoices):
        BUY = "Buy"
        SELL = "Sell"

    account = models.ForeignKey(TradingAccount, on_delete=models.CASCADE, related_name="trades")
    ticket = models.CharField(max_length=40)
    symbol = models.ForeignKey(Symbol, on_delete=models.PROTECT)
    side = models.CharField(max_length=4, choices=Side.choices)
    lots = models.DecimalField(max_digits=14, decimal_places=4)
    open_time = models.DateTimeField()
    close_time = models.DateTimeField(null=True, blank=True, db_index=True)
    open_price = models.DecimalField(max_digits=18, decimal_places=6)
    close_price = models.DecimalField(max_digits=18, decimal_places=6, null=True, blank=True)  # current price while open
    profit = money()
    commission = money()
    swap = money()
    # revenue report
    commission_revenue = money()
    markup_revenue = money()
    markup = models.DecimalField(max_digits=12, decimal_places=5, default=ZERO)
    volume_fee = money()
    partial_lots = models.DecimalField(max_digits=14, decimal_places=4, default=ZERO)
    initiated_by = models.CharField(max_length=40, blank=True)
    revenue_error = models.CharField(max_length=255, blank=True)
    rebates_processed = models.BooleanField(default=False)

    class Meta:
        ordering = ["-open_time"]
        constraints = [models.UniqueConstraint(fields=["account", "ticket"], name="uniq_account_ticket")]


class GroupRequest(models.Model):
    name = models.CharField(max_length=80)
    details = models.JSONField(default=dict, blank=True)
    symbols = models.JSONField(default=list, blank=True)  # [{"symbol": 1, "commission": 0, "buy": 0, "sell": 0}]
    requested_by = models.ForeignKey(USER, null=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]


class ExposureCover(models.Model):
    """Covered volume and average price typed in on the Global Exposure tab."""

    symbol_name = models.CharField(max_length=40, unique=True)
    covered_volume = models.DecimalField(max_digits=18, decimal_places=4, default=ZERO)
    average_price = models.DecimalField(max_digits=18, decimal_places=6, default=ZERO)


class PlatformLog(models.Model):
    platform = models.ForeignKey(Platform, on_delete=models.CASCADE, related_name="logs")
    kind = models.CharField(max_length=10, default="account")  # group | account
    created_by = models.ForeignKey(USER, null=True, on_delete=models.SET_NULL)
    note = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]


class EquitySnapshot(models.Model):
    """One row per account and day: the last figures taken that day, so "yesterday" can be compared with now."""

    account = models.ForeignKey(TradingAccount, on_delete=models.CASCADE, related_name="snapshots")
    date = models.DateField()
    balance = money()
    credit = money()
    floating_pl = money()
    equity = money()

    class Meta:
        ordering = ["-date"]
        constraints = [models.UniqueConstraint(fields=["account", "date"], name="uniq_snapshot_account_date")]
