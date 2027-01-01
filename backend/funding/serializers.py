from rest_framework import serializers

from clients.serializers import check_upload

from .models import ClientPaymentMethod, CompanyWalletEntry, Invoice, InvoicePayment, Transaction, TransactionType


class TransactionTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = TransactionType
        fields = ["id", "name", "kind", "sign", "disabled"]


class TransactionSerializer(serializers.ModelSerializer):
    client_name = serializers.CharField(source="client.name", read_only=True)
    type_name = serializers.CharField(source="type.kind", read_only=True)
    sub_type = serializers.CharField(source="type.name", read_only=True)
    method_name = serializers.CharField(source="method.name", default="", read_only=True)
    from_label = serializers.CharField(read_only=True)
    to_label = serializers.CharField(read_only=True)
    created_by_name = serializers.CharField(source="created_by.name", default="Client", read_only=True)
    amount_processed = serializers.DecimalField(max_digits=18, decimal_places=2, required=False, allow_null=True)
    transfer_copy = serializers.FileField(required=False, validators=[check_upload])

    class Meta:
        model = Transaction
        fields = [
            "id", "type", "type_name", "sub_type", "client", "client_name", "to_client", "task", "method", "method_name", "from_account",
            "to_account", "from_label", "to_label", "amount_requested", "amount_processed", "currency", "commission", "tx_id",
            "transfer_copy", "payment_details", "note", "platform_note", "notify_client", "instant", "status", "created_by_name",
            "created_at", "completed_at",
        ]
        read_only_fields = ["task", "currency", "instant", "status", "completed_at"]

    def _positive(self, value):
        if value is not None and value <= 0:
            raise serializers.ValidationError("Enter an amount above 0.")
        return value

    validate_amount_requested = validate_amount_processed = _positive

    def validate_commission(self, value):
        if value < 0:
            raise serializers.ValidationError("Must be 0 or more.")
        return value


class ClientPaymentMethodSerializer(serializers.ModelSerializer):
    client_name = serializers.CharField(source="client.name", read_only=True)
    type_name = serializers.CharField(source="type.name", read_only=True)
    used_as = serializers.CharField(source="type.used_as", read_only=True)
    task_status = serializers.CharField(source="task.status", default="", read_only=True)
    currency = serializers.CharField(source="task.currency", default="", read_only=True)
    attachment = serializers.FileField(source="task.doc_file", default=None, read_only=True)
    approved_by = serializers.SerializerMethodField()
    approved_date = serializers.SerializerMethodField()

    def _approval(self, obj):
        return obj.task if obj.status == "Approved" and obj.task else None

    def get_approved_by(self, obj):
        task = self._approval(obj)
        return task.processed_by.name if task and task.processed_by else ""

    def get_approved_date(self, obj):
        task = self._approval(obj)
        return task.processed_at.strftime("%Y-%m-%d %H:%M:%S") if task and task.processed_at else ""

    class Meta:
        model = ClientPaymentMethod
        fields = [
            "id", "client", "client_name", "type", "type_name", "task", "title", "iban", "holder_name", "bank_name", "bank_address", "swift",
            "account_number", "wallet_address", "wallet_holder", "network_name", "status", "created_at",
            "used_as", "task_status", "currency", "attachment", "approved_by", "approved_date",
        ]
        read_only_fields = ["task", "status"]


class InvoiceSerializer(serializers.ModelSerializer):
    whitelabel_name = serializers.CharField(source="whitelabel.name", read_only=True)
    products = serializers.SerializerMethodField()

    class Meta:
        model = Invoice
        fields = ["id", "date", "whitelabel", "whitelabel_name", "lines", "products", "amount", "status", "note", "attachment"]

    def get_products(self, obj):
        return ", ".join(str(line.get("product", "")) for line in obj.lines)


class InvoicePaymentSerializer(serializers.ModelSerializer):
    operator_name = serializers.CharField(source="operator.name", default="", read_only=True)

    class Meta:
        model = InvoicePayment
        fields = ["id", "invoice", "created_at", "operator_name", "requested", "paid", "status", "message"]


class CompanyWalletEntrySerializer(serializers.ModelSerializer):
    class Meta:
        model = CompanyWalletEntry
        fields = ["id", "created_at", "account", "source", "type", "amount", "currency", "comment"]
