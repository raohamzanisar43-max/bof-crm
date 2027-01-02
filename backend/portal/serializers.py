from django.utils import timezone
from rest_framework import serializers

from clients.models import Document
from clients.serializers import check_upload
from funding.models import ClientPaymentMethod, Transaction
from tasks.models import Task
from trading.models import Trade, TradingAccount
from trading.services import available_to_withdraw

SIGNATURES = (b"\xff\xd8\xff", b"\x89PNG\r\n\x1a\n", b"%PDF-")


def check_file(file):
    """The CRM's size and extension rule, plus the real content of the file."""
    check_upload(file)
    if file:
        start = file.read(8)
        file.seek(0)
        if not start.startswith(SIGNATURES):
            raise serializers.ValidationError("We accept JPEG, PNG, JPG and PDF, not exceeding 10 MB.")
    return file


class AccountSerializer(serializers.ModelSerializer):
    type_name = serializers.CharField(source="account_type.name", default="", read_only=True)
    server = serializers.CharField(source="platform.name", read_only=True)
    kind = serializers.CharField(source="platform.kind", read_only=True)
    is_pamm = serializers.BooleanField(source="platform.is_pamm", read_only=True)
    status = serializers.SerializerMethodField()
    available = serializers.SerializerMethodField()
    leverages = serializers.SerializerMethodField()
    equity = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)

    class Meta:
        model = TradingAccount
        fields = ["id", "login", "type_name", "server", "kind", "is_pamm", "balance", "credit", "equity", "available", "currency", "leverage", "leverages",
                  "is_demo", "status", "created_at"]

    def get_status(self, obj):
        return "Active" if obj.enabled else "Disabled"

    def get_available(self, obj):
        return "0.00" if obj.is_demo or not obj.enabled else str(available_to_withdraw(obj))

    def get_leverages(self, obj):
        return [int(x) for x in obj.rule.leverages] if obj.rule and obj.platform.is_external else []


class TransactionSerializer(serializers.ModelSerializer):
    type = serializers.SerializerMethodField()
    sub_type = serializers.CharField(source="type.name", read_only=True)
    method = serializers.CharField(source="method.name", default="", read_only=True)
    from_label = serializers.SerializerMethodField()
    to_label = serializers.SerializerMethodField()
    payment_details = serializers.SerializerMethodField()
    can_cancel = serializers.SerializerMethodField()

    class Meta:
        model = Transaction
        fields = ["id", "type", "sub_type", "method", "created_at", "completed_at", "tx_id", "from_label", "to_label", "amount_requested",
                  "amount_processed", "currency", "status", "payment_details", "can_cancel"]

    def get_type(self, obj):
        return obj.type.kind.capitalize()

    def _received(self, obj):
        return obj.client_id != self.context["client"].pk

    def get_from_label(self, obj):
        return "Another client" if self._received(obj) else obj.from_label

    def get_payment_details(self, obj):
        return "" if self._received(obj) else obj.payment_details

    def get_to_label(self, obj):
        return "Another client" if obj.to_client_id and obj.to_client_id != self.context["client"].pk else obj.to_label

    def get_can_cancel(self, obj):
        return bool(obj.status == "Pending" and obj.task and obj.task.initiated_on == "Portal")


def request_status(task):
    if task.is_open:
        return "Pending"
    return {"Approved - Closed": "Approved", "Not Approved - Closed": "Declined"}.get(task.status, "Cancelled")


class RequestSerializer(serializers.ModelSerializer):
    type = serializers.CharField(source="topic", read_only=True)
    status = serializers.SerializerMethodField()
    amount = serializers.SerializerMethodField()
    currency = serializers.CharField(source="transaction.currency", default="", read_only=True)
    attachment = serializers.SerializerMethodField()
    payment_details = serializers.SerializerMethodField()
    reason = serializers.SerializerMethodField()

    class Meta:
        model = Task
        fields = ["id", "type", "title", "status", "created_at", "processed_at", "amount", "currency", "attachment", "payment_details", "reason"]

    def get_status(self, obj):
        return request_status(obj)

    def get_amount(self, obj):
        return str(obj.transaction.amount_requested) if hasattr(obj, "transaction") else ""

    def get_attachment(self, obj):
        return obj.document.pk if hasattr(obj, "document") else None

    def get_payment_details(self, obj):
        if hasattr(obj, "payment_method"):
            return obj.payment_method.type.name
        row = getattr(obj, "transaction", None)
        return (row.payment_details or (row.method.name if row.method else "")) if row else ""

    def get_reason(self, obj):
        return "" if obj.silent or obj.is_open else obj.reason  # a silent decline is not explained to the client


class DocumentSerializer(serializers.ModelSerializer):
    type_name = serializers.CharField(source="type.name", read_only=True)
    attachments = serializers.SerializerMethodField()
    has_back = serializers.SerializerMethodField()
    file = serializers.FileField(write_only=True, validators=[check_file])
    back_file = serializers.FileField(write_only=True, required=False, validators=[check_file])

    class Meta:
        model = Document
        fields = ["id", "type", "type_name", "status", "title", "created_at", "expiry_date", "document_number", "country_of_issue", "address",
                  "last_4_digits", "file", "back_file", "attachments", "has_back"]
        read_only_fields = ["status"]

    def get_attachments(self, obj):
        return 1 + bool(obj.back_file)

    def get_has_back(self, obj):
        return bool(obj.back_file)

    def validate_type(self, kind):
        if kind.form_type != "document" or not kind.enabled or kind.deleted or kind.name == "Sumsub":
            raise serializers.ValidationError("This document type is not available.")
        return kind

    def validate_expiry_date(self, value):
        if value and value < timezone.localdate():
            raise serializers.ValidationError("This document has expired.")
        return value

    def validate(self, attrs):
        missing = {f: "This field is required." for f in attrs["type"].required_fields if f in self.fields and not attrs.get(f)}
        if missing:
            raise serializers.ValidationError(missing)
        return attrs


class PaymentMethodSerializer(serializers.ModelSerializer):
    type_name = serializers.CharField(source="type.name", read_only=True)
    used_as = serializers.CharField(source="type.used_as", read_only=True)
    currency = serializers.SerializerMethodField()
    account = serializers.SerializerMethodField()
    reviewed_at = serializers.DateTimeField(source="task.processed_at", default=None, read_only=True)

    class Meta:
        model = ClientPaymentMethod
        fields = ["id", "type", "type_name", "title", "status", "used_as", "currency", "account", "holder_name", "bank_name", "network_name",
                  "created_at", "reviewed_at"]

    def get_currency(self, obj):
        from .services import method_currency

        return method_currency(obj.type)

    def get_account(self, obj):
        value = obj.wallet_address or obj.iban or obj.account_number
        return f"•••• {value[-4:]}" if len(value) > 4 else value


class TradeSerializer(serializers.ModelSerializer):
    symbol = serializers.CharField(source="symbol.name", read_only=True)
    login = serializers.CharField(source="account.login", read_only=True)
    status = serializers.SerializerMethodField()

    class Meta:
        model = Trade
        fields = ["id", "ticket", "symbol", "login", "side", "lots", "open_price", "close_price", "profit", "commission", "swap", "open_time",
                  "close_time", "initiated_by", "status"]

    def get_status(self, obj):
        return "Closed" if obj.close_time else "Open"


class AmountSerializer(serializers.Serializer):
    """Money forms. Accounts and methods are checked against the client in services."""

    amount = serializers.DecimalField(max_digits=18, decimal_places=2)
    from_account = serializers.IntegerField(required=False)
    to_account = serializers.IntegerField(required=False)
    method = serializers.IntegerField(required=False)
    payment_method = serializers.IntegerField(required=False)
    tx_id = serializers.CharField(required=False, allow_blank=True, max_length=120)
    transfer_copy = serializers.FileField(required=False, validators=[check_file])

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError("Enter an amount above 0.")
        return value
