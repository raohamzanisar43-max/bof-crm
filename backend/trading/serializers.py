from decimal import Decimal

from rest_framework import serializers

from .models import (
    AccountGroup, AccountType, AccountTypeRule, ExposureCover, GroupRequest, Platform, PlatformLog, Symbol, SymbolMarkup, Trade,
    TradingAccount,
)


class PlatformSerializer(serializers.ModelSerializer):
    status = serializers.SerializerMethodField()

    class Meta:
        model = Platform
        fields = [
            "id", "name", "kind", "enabled", "status", "socket_enabled", "last_active", "portal_ordering", "is_pamm",
            "pamm_processing_time", "pamm_investor_linking",
        ]
        read_only_fields = ["last_active"]

    def get_status(self, obj):
        return "Enabled" if obj.enabled else "Disabled"


class AccountTypeSerializer(serializers.ModelSerializer):
    platform_name = serializers.CharField(source="platform.name", read_only=True)
    rules_count = serializers.IntegerField(source="rules.count", read_only=True)
    status = serializers.SerializerMethodField()

    class Meta:
        model = AccountType
        fields = ["id", "platform", "platform_name", "name", "currency", "is_demo", "show_in_portal", "enabled", "status", "portal_ordering", "rules_count"]

    def get_status(self, obj):
        return "Enabled" if obj.enabled else "Disabled"


class AccountTypeRuleSerializer(serializers.ModelSerializer):
    default_group_name = serializers.CharField(source="default_group.name", default="", read_only=True)
    country_names = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()

    class Meta:
        model = AccountTypeRule
        fields = [
            "id", "account_type", "name", "default_group", "default_group_name", "opening_strategy", "allowed_accounts",
            "connected_pamm_platform", "performance_fee", "is_paid", "paid_amount", "regions", "countries", "country_names", "kyc_rules",
            "leverages", "leverage_names", "default_leverage", "leverage_strategy", "disclosure_enabled", "disclosure_kind",
            "disclosure_text", "disclosure_link", "min_deposit", "commission", "spread", "contract_size", "description", "enabled", "status",
        ]

    def get_country_names(self, obj):
        return ", ".join(c.name for c in obj.countries.all()) or "All"

    def get_status(self, obj):
        return "Enabled" if obj.enabled else "Disabled"


class AccountGroupSerializer(serializers.ModelSerializer):
    platform_name = serializers.CharField(source="platform.name", read_only=True)
    account_type_name = serializers.CharField(source="account_type.name", default="", read_only=True)
    edited_by_name = serializers.CharField(source="edited_by.name", default="", read_only=True)

    class Meta:
        model = AccountGroup
        fields = [
            "id", "platform", "platform_name", "name", "currency", "swap_free", "account_type", "account_type_name", "swap_add_on",
            "portal_ordering", "enabled", "edited_by_name", "edited_at",
        ]


class SymbolSerializer(serializers.ModelSerializer):
    class Meta:
        model = Symbol
        fields = ["id", "platform", "name", "category", "description", "contract_size", "override_contract", "point"]


class SymbolMarkupSerializer(serializers.ModelSerializer):
    platform_name = serializers.CharField(source="symbol.platform.name", read_only=True)
    symbol_name = serializers.CharField(source="symbol.name", read_only=True)
    group_name = serializers.CharField(source="group.name", read_only=True)
    edited_by_name = serializers.CharField(source="edited_by.name", default="", read_only=True)

    class Meta:
        model = SymbolMarkup
        fields = ["id", "symbol", "group", "platform_name", "symbol_name", "group_name", "markup_value", "pip_cost", "edited_by_name"]


class BulkMarkupSerializer(serializers.Serializer):
    markup_value = serializers.DecimalField(max_digits=12, decimal_places=5)
    pip_cost = serializers.DecimalField(max_digits=12, decimal_places=5, required=False)
    all = serializers.BooleanField(required=False)
    group = serializers.IntegerField(required=False)
    ids = serializers.ListField(child=serializers.IntegerField(), required=False)


class TradingAccountSerializer(serializers.ModelSerializer):
    client_name = serializers.CharField(source="client.name", default="", read_only=True)
    platform_name = serializers.CharField(source="platform.name", read_only=True)
    platform_kind = serializers.CharField(source="platform.kind", read_only=True)
    type_name = serializers.CharField(source="account_type.name", default="", read_only=True)
    group_name = serializers.CharField(source="group.name", default="", read_only=True)
    rule_name = serializers.CharField(source="rule.name", default="", read_only=True)
    status = serializers.SerializerMethodField()
    equity = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    real_equity = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    margin_free = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    margin_level = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    deposits = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    withdrawals = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    pending_deposits = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    pending_withdrawals = serializers.DecimalField(max_digits=18, decimal_places=2, read_only=True)
    available = serializers.SerializerMethodField()

    class Meta:
        model = TradingAccount
        fields = [
            "id", "client", "client_name", "role", "login", "platform", "platform_name", "platform_kind", "account_type", "type_name",
            "group", "group_name", "rule_name", "book", "is_demo", "leverage", "currency", "balance", "credit", "margin", "margin_free",
            "margin_level", "floating_pl", "equity", "real_equity", "deposits", "withdrawals", "pending_deposits", "pending_withdrawals",
            "available", "read_only", "enabled", "status", "is_pamm_trader", "note", "created_at",
        ]
        read_only_fields = [f for f in fields if f not in ("group", "book", "read_only", "enabled", "note", "is_pamm_trader")]

    def get_status(self, obj):
        return "Read Only" if obj.read_only else "Enabled" if obj.enabled else "Disabled"

    def get_available(self, obj):
        pending = getattr(obj, "pending_withdrawals", None) or Decimal("0")
        return str(max(Decimal("0"), min(obj.balance, obj.real_equity - obj.margin) - pending))

    def validate_group(self, group):
        if group and self.instance and group.platform_id != self.instance.platform_id:
            raise serializers.ValidationError("This group belongs to another platform.")
        return group


class TradeSerializer(serializers.ModelSerializer):
    client = serializers.IntegerField(source="account.client_id", read_only=True)
    client_name = serializers.CharField(source="account.client.name", default="", read_only=True)
    login = serializers.CharField(source="account.login", read_only=True)
    group_name = serializers.CharField(source="account.group.name", default="", read_only=True)
    symbol_name = serializers.CharField(source="symbol.name", read_only=True)
    contract_size = serializers.DecimalField(source="symbol.contract_size", max_digits=18, decimal_places=4, read_only=True)
    total_revenue = serializers.SerializerMethodField()
    volume = serializers.SerializerMethodField()
    partial_volume = serializers.SerializerMethodField()
    client_tags = serializers.SerializerMethodField()

    class Meta:
        model = Trade
        fields = [
            "id", "account", "client", "client_name", "login", "group_name", "ticket", "symbol", "symbol_name", "side", "lots", "open_time",
            "close_time", "open_price", "close_price", "profit", "commission", "swap", "commission_revenue", "markup_revenue",
            "total_revenue", "markup", "volume_fee", "partial_lots", "contract_size", "volume", "partial_volume", "initiated_by",
            "revenue_error", "client_tags",
        ]

    def get_total_revenue(self, obj):
        return str(obj.commission_revenue + obj.markup_revenue)

    def get_volume(self, obj):
        return str((obj.lots * obj.symbol.contract_size).quantize(Decimal("0.01")))

    def get_partial_volume(self, obj):
        return str((obj.partial_lots * obj.symbol.contract_size).quantize(Decimal("0.01")))

    def get_client_tags(self, obj):
        return ", ".join(t.name for t in obj.account.client.tags.all()) if obj.account.client else ""


class GroupRequestSerializer(serializers.ModelSerializer):
    requested_by_name = serializers.CharField(source="requested_by.name", default="", read_only=True)

    class Meta:
        model = GroupRequest
        fields = ["id", "created_at", "name", "details", "symbols", "requested_by_name"]


class ExposureCoverSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExposureCover
        fields = ["id", "symbol_name", "covered_volume", "average_price"]
        extra_kwargs = {"symbol_name": {"validators": []}}

    def create(self, validated):
        row, _ = ExposureCover.objects.update_or_create(symbol_name=validated.pop("symbol_name"), defaults=validated)
        return row


class PlatformLogSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.name", default="", read_only=True)

    class Meta:
        model = PlatformLog
        fields = ["id", "platform", "kind", "created_at", "created_by_name", "note"]
