from django.utils import timezone
from rest_framework import serializers

from .models import Task


class TaskSerializer(serializers.ModelSerializer):
    client_name = serializers.CharField(source="client.name", read_only=True)
    client_email = serializers.CharField(source="client.email", read_only=True)
    client_state = serializers.CharField(source="client.state", read_only=True)
    client_country = serializers.CharField(source="client.country.name", default="", read_only=True)
    client_country_symbol = serializers.CharField(source="client.country.symbol", default="", read_only=True)
    client_city = serializers.CharField(source="client.city.name", default="", read_only=True)
    client_verified = serializers.BooleanField(source="client.verified", read_only=True)
    sales_manager = serializers.CharField(source="client.manager.name", default="", read_only=True)
    company = serializers.SerializerMethodField()
    assigned_to_name = serializers.CharField(source="assigned_to.name", default="", read_only=True)
    created_by_name = serializers.CharField(source="created_by.name", default="Client", read_only=True)
    processed_by_name = serializers.CharField(source="processed_by.name", default="", read_only=True)
    platform_name = serializers.CharField(source="platform.name", default="", read_only=True)
    account_login = serializers.CharField(source="account.login", default="", read_only=True)
    account_group = serializers.CharField(source="account.group.name", default="", read_only=True)
    account_leverage = serializers.IntegerField(source="account.leverage", default=None, read_only=True)
    account_currency = serializers.CharField(source="account.currency", default="", read_only=True)
    duration = serializers.SerializerMethodField()
    is_open = serializers.BooleanField(read_only=True)
    # transaction
    amount = serializers.DecimalField(source="transaction.amount_requested", max_digits=18, decimal_places=2, default=None, read_only=True)
    amount_processed = serializers.DecimalField(source="transaction.amount_processed", max_digits=18, decimal_places=2, default=None, read_only=True)
    currency = serializers.CharField(source="transaction.currency", default="", read_only=True)
    commission = serializers.DecimalField(source="transaction.commission", max_digits=18, decimal_places=2, default=None, read_only=True)
    method = serializers.CharField(source="transaction.method.name", default="", read_only=True)
    from_account = serializers.CharField(source="transaction.from_label", default="", read_only=True)
    to_account = serializers.CharField(source="transaction.to_label", default="", read_only=True)
    from_server = serializers.CharField(source="transaction.from_account.platform.name", default="", read_only=True)
    to_server = serializers.CharField(source="transaction.to_account.platform.name", default="", read_only=True)
    payment_detail = serializers.CharField(source="transaction.payment_details", default="", read_only=True)
    transaction_id = serializers.IntegerField(source="transaction.id", default=None, read_only=True)
    # document
    doc_type = serializers.CharField(source="document.type.name", default="", read_only=True)
    doc_file = serializers.FileField(source="document.file", default=None, read_only=True)
    doc_back_file = serializers.FileField(source="document.back_file", default=None, read_only=True)
    expiry_date = serializers.DateField(source="document.expiry_date", default=None, read_only=True)
    country_of_issue = serializers.CharField(source="document.country_of_issue.name", default="", read_only=True)
    doc_country = serializers.CharField(source="document.country.name", default="", read_only=True)
    doc_city = serializers.CharField(source="document.city.name", default="", read_only=True)
    document_number = serializers.CharField(source="document.document_number", default="", read_only=True)
    doc_address = serializers.CharField(source="document.address", default="", read_only=True)
    last_4_digits = serializers.CharField(source="document.last_4_digits", default="", read_only=True)
    document_title = serializers.CharField(source="document.title", default="", read_only=True)
    # client payment method
    iban = serializers.CharField(source="payment_method.iban", default="", read_only=True)
    holder_name = serializers.CharField(source="payment_method.holder_name", default="", read_only=True)
    bank_name = serializers.CharField(source="payment_method.bank_name", default="", read_only=True)
    bank_address = serializers.CharField(source="payment_method.bank_address", default="", read_only=True)
    swift = serializers.CharField(source="payment_method.swift", default="", read_only=True)
    account_number = serializers.CharField(source="payment_method.account_number", default="", read_only=True)
    method_title = serializers.CharField(source="payment_method.title", default="", read_only=True)
    wallet_address = serializers.CharField(source="payment_method.wallet_address", default="", read_only=True)
    wallet_holder = serializers.CharField(source="payment_method.wallet_holder", default="", read_only=True)
    network_name = serializers.CharField(source="payment_method.network_name", default="", read_only=True)
    new_value = serializers.SerializerMethodField()

    class Meta:
        model = Task
        fields = [
            "id", "topic", "type", "status", "priority", "title", "note", "client", "client_name", "client_email", "client_state",
            "client_country", "client_country_symbol", "client_city", "client_verified", "sales_manager", "company", "account",
            "account_login", "account_group", "account_leverage", "account_currency", "platform", "platform_name", "initiated_on",
            "payload", "assigned_to", "assigned_to_name", "created_by_name", "created_at", "processed_by_name", "processed_at", "reason",
            "silent", "confirmation_image", "duration", "is_open", "amount", "amount_processed", "currency", "commission", "method",
            "from_account", "to_account", "from_server", "to_server", "payment_detail", "transaction_id", "doc_type", "doc_file", "doc_back_file",
            "expiry_date", "country_of_issue", "doc_country", "doc_city", "document_number", "doc_address", "last_4_digits",
            "document_title", "iban", "holder_name", "bank_name", "bank_address", "swift", "account_number", "method_title",
            "wallet_address", "wallet_holder", "network_name", "new_value",
        ]
        read_only_fields = ["status", "processed_at", "reason", "silent", "initiated_on", "assigned_to"]

    def validate(self, attrs):
        if self.instance is None and attrs["topic"] in ("Deposit", "Withdrawal", "Transfer", "Credit", "Documents", "Payment"):
            raise serializers.ValidationError({"topic": "Create this from New Transaction, New Document or Payment Methods."})
        account = attrs.get("account")
        client = attrs.get("client") or getattr(self.instance, "client", None)
        if account and account.client_id != client.pk:
            raise serializers.ValidationError({"account": "This account belongs to another client."})
        return attrs

    def get_company(self, obj):
        from company.services import get_setting

        if not hasattr(self, "_company"):
            self._company = get_setting("company_name")
        return self._company

    def get_duration(self, obj):
        minutes = int(((obj.processed_at or timezone.now()) - obj.created_at).total_seconds() // 60)
        return f"{minutes // 60} Hours {minutes % 60} Minutes"

    def get_new_value(self, obj):
        return obj.payload.get("leverage") or obj.payload.get("new") or ""
