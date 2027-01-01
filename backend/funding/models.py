from decimal import Decimal

from django.conf import settings
from django.db import models
from django.db.models import Q

USER = settings.AUTH_USER_MODEL
ZERO = Decimal("0")


def money(**kwargs):
    return models.DecimalField(max_digits=18, decimal_places=2, **kwargs)


class TransactionType(models.Model):
    class Kind(models.TextChoices):
        DEPOSIT = "deposit"
        WITHDRAWAL = "withdrawal"
        TRANSFER = "transfer"
        CREDIT = "credit"

    name = models.CharField(max_length=80)
    kind = models.CharField(max_length=12, choices=Kind.choices)
    sign = models.SmallIntegerField(default=1)  # credit in = 1, credit out = -1
    disabled = models.BooleanField(default=False)

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return self.name


class Transaction(models.Model):
    class Status(models.TextChoices):
        PENDING = "Pending"
        APPROVED = "Approved"
        DECLINED = "Declined"
        CANCELLED = "Cancelled"

    type = models.ForeignKey(TransactionType, on_delete=models.PROTECT)
    client = models.ForeignKey("clients.Client", on_delete=models.PROTECT, related_name="transactions")
    to_client = models.ForeignKey("clients.Client", null=True, blank=True, on_delete=models.PROTECT, related_name="received_transactions")
    task = models.OneToOneField("tasks.Task", null=True, blank=True, on_delete=models.SET_NULL, related_name="transaction")
    method = models.ForeignKey("company.DocumentType", null=True, blank=True, on_delete=models.PROTECT)
    from_account = models.ForeignKey("trading.TradingAccount", null=True, blank=True, on_delete=models.PROTECT, related_name="transactions_out")
    to_account = models.ForeignKey("trading.TradingAccount", null=True, blank=True, on_delete=models.PROTECT, related_name="transactions_in")
    amount_requested = money()
    amount_processed = money()
    currency = models.CharField(max_length=10)
    commission = money(default=ZERO)
    tx_id = models.CharField(max_length=120, blank=True)
    transfer_copy = models.FileField(upload_to="transactions/", blank=True)
    payment_details = models.CharField(max_length=255, blank=True)
    note = models.CharField(max_length=255, blank=True)
    platform_note = models.CharField(max_length=255, blank=True)
    notify_client = models.BooleanField(default=True)
    instant = models.BooleanField(default=False)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING, db_index=True)
    created_by = models.ForeignKey(USER, null=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-id"]
        constraints = [
            models.CheckConstraint(condition=Q(amount_requested__gt=0) & Q(amount_processed__gt=0), name="transaction_amount_positive")
        ]

    @property
    def from_label(self):
        return str(self.from_account) if self.from_account_id else (self.method.name if self.method_id else "")

    @property
    def to_label(self):
        return str(self.to_account) if self.to_account_id else (self.method.name if self.method_id else "")


class ClientPaymentMethod(models.Model):
    client = models.ForeignKey("clients.Client", on_delete=models.CASCADE, related_name="payment_methods")
    type = models.ForeignKey("company.DocumentType", on_delete=models.PROTECT)
    task = models.OneToOneField("tasks.Task", null=True, blank=True, on_delete=models.SET_NULL, related_name="payment_method")
    title = models.CharField(max_length=100, blank=True)
    iban = models.CharField(max_length=60, blank=True)
    holder_name = models.CharField(max_length=150, blank=True)
    bank_name = models.CharField(max_length=150, blank=True)
    bank_address = models.CharField(max_length=255, blank=True)
    swift = models.CharField(max_length=40, blank=True)
    account_number = models.CharField(max_length=60, blank=True)
    wallet_address = models.CharField(max_length=150, blank=True)
    wallet_holder = models.CharField(max_length=150, blank=True)
    network_name = models.CharField(max_length=60, blank=True)
    status = models.CharField(max_length=10, default="Pending")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]


class Invoice(models.Model):
    class Status(models.TextChoices):
        UNPAID = "Unpaid"
        PAID = "Paid"

    whitelabel = models.ForeignKey("company.Whitelabel", on_delete=models.PROTECT, related_name="invoices")
    date = models.DateField()
    lines = models.JSONField(default=list)  # [{"product": "", "amount": "0.00"}]
    amount = money()
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.UNPAID)
    note = models.CharField(max_length=255, blank=True)
    attachment = models.FileField(upload_to="invoices/%Y/%m/", blank=True)

    class Meta:
        ordering = ["-date", "-id"]


class InvoicePayment(models.Model):
    invoice = models.ForeignKey(Invoice, on_delete=models.CASCADE, related_name="payments")
    operator = models.ForeignKey(USER, null=True, on_delete=models.SET_NULL)
    requested = money()
    paid = money(default=ZERO)
    status = models.CharField(max_length=20, default="Pending")
    message = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]


class CompanyWalletEntry(models.Model):
    source = models.CharField(max_length=40)
    type = models.CharField(max_length=20, default="Transfer In")
    amount = money()
    currency = models.CharField(max_length=10, default="USD")
    comment = models.CharField(max_length=255, blank=True)
    account = models.ForeignKey("trading.TradingAccount", on_delete=models.PROTECT, related_name="wallet_entries")
    created_by = models.ForeignKey(USER, null=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-id"]
