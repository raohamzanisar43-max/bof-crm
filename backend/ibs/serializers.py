from rest_framework import serializers

from .models import Campaign, IBLink, Rebate, RebateIssue, RebateRule, RebateValue, SalesLink
from .services import link_url


class CampaignSerializer(serializers.ModelSerializer):
    rules_count = serializers.IntegerField(read_only=True)
    ibs_count = serializers.IntegerField(read_only=True)
    currencies = serializers.SerializerMethodField()
    platform_names = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()

    class Meta:
        model = Campaign
        fields = [
            "id", "name", "kind", "rules_count", "ibs_count", "is_default", "currencies", "active", "status", "platforms", "platform_names",
            "groups", "account_types", "excluded_clients", "excluded_accounts",
        ]

    def get_currencies(self, obj):
        return ", ".join(sorted({r.currency for r in obj.rules.all()}))

    def get_platform_names(self, obj):
        return ", ".join(p.name for p in obj.platforms.all()) or "All"

    def get_status(self, obj):
        return "Active" if obj.active else "Disabled"


class RebateRuleSerializer(serializers.ModelSerializer):
    platform_names = serializers.SerializerMethodField()
    ib_names = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()

    class Meta:
        model = RebateRule
        fields = [
            "id", "campaign", "name", "type", "levels", "levels_type", "auto_referral", "currency", "active", "status", "platforms",
            "platform_names", "groups", "account_types", "direct_ibs", "ib_names", "excluded_clients", "excluded_accounts", "bonus_percent",
        ]

    def validate_levels(self, value):
        if not 1 <= value <= 20:
            raise serializers.ValidationError("Use 1 to 20 levels.")
        return value

    def get_platform_names(self, obj):
        return ", ".join(p.name for p in obj.platforms.all()) or "All"

    def get_ib_names(self, obj):
        return ", ".join(f"{c.name} ({c.pk})" for c in obj.direct_ibs.all())

    def get_status(self, obj):
        return "Active" if obj.active else "Disabled"


class RebateValueSerializer(serializers.ModelSerializer):
    class Meta:
        model = RebateValue
        fields = ["id", "symbol", "level", "value"]


class RebateSerializer(serializers.ModelSerializer):
    client = serializers.IntegerField(source="trade.account.client_id", default=None, read_only=True)
    client_name = serializers.CharField(source="trade.account.client.name", default="", read_only=True)
    ib_name = serializers.CharField(source="ib.name", read_only=True)
    login = serializers.CharField(source="trade.account.login", default="", read_only=True)
    ticket = serializers.CharField(source="trade.ticket", default="", read_only=True)
    close_time = serializers.DateTimeField(source="trade.close_time", default=None, read_only=True)
    platform_name = serializers.CharField(source="trade.account.platform.name", default="", read_only=True)
    symbol_name = serializers.CharField(source="trade.symbol.name", default="", read_only=True)
    lots = serializers.DecimalField(source="trade.lots", max_digits=14, decimal_places=4, default=None, read_only=True)
    contract_size = serializers.DecimalField(source="trade.symbol.contract_size", max_digits=18, decimal_places=4, default=None, read_only=True)
    platform_commission = serializers.DecimalField(source="trade.commission", max_digits=18, decimal_places=2, default=None, read_only=True)
    campaign_name = serializers.CharField(source="campaign.name", read_only=True)
    rule_name = serializers.CharField(source="rule.name", read_only=True)

    class Meta:
        model = Rebate
        fields = [
            "id", "client", "client_name", "ib", "ib_name", "login", "ticket", "close_time", "platform_name", "symbol_name", "lots",
            "contract_size", "amount", "currency", "platform_commission", "campaign", "campaign_name", "rule", "rule_name", "level", "created_at",
        ]


class RebateIssueSerializer(serializers.ModelSerializer):
    ticket = serializers.CharField(source="trade.ticket", read_only=True)
    symbol_name = serializers.CharField(source="trade.symbol.name", read_only=True)
    client = serializers.IntegerField(source="trade.account.client_id", read_only=True)
    client_name = serializers.CharField(source="trade.account.client.name", default="", read_only=True)
    ib_name = serializers.CharField(source="ib.name", default="", read_only=True)
    login = serializers.CharField(source="trade.account.login", read_only=True)
    group_name = serializers.CharField(source="trade.account.group.name", default="", read_only=True)
    type_name = serializers.CharField(source="trade.account.account_type.name", default="", read_only=True)

    class Meta:
        model = RebateIssue
        fields = ["id", "ticket", "symbol_name", "client", "client_name", "ib", "ib_name", "login", "group_name", "type_name", "campaign", "rule", "error", "attempt_at"]


class IBLinkSerializer(serializers.ModelSerializer):
    client_name = serializers.CharField(source="client.name", read_only=True)
    company = serializers.CharField(source="client.company_info", read_only=True)
    link = serializers.SerializerMethodField()
    registrations = serializers.IntegerField(source="registrations_count", default=0, read_only=True)
    funded = serializers.IntegerField(source="funded_count", default=0, read_only=True)
    kyc_rule_name = serializers.CharField(source="kyc_rule.name", default="", read_only=True)

    class Meta:
        model = IBLink
        fields = [
            "id", "client", "client_name", "company", "name", "link", "option", "is_special", "active", "kyc_rule", "kyc_rule_name", "clicks",
            "registrations", "funded", "created_at",
        ]
        read_only_fields = ["clicks"]

    def get_link(self, obj):
        return link_url("ib", obj.code)

    def validate_client(self, client):
        if not client.is_ib:
            raise serializers.ValidationError("Set this client as IB first.")
        return client


class SalesLinkSerializer(serializers.ModelSerializer):
    owner_name = serializers.CharField(source="owner.name", read_only=True)
    link = serializers.SerializerMethodField()
    registrations = serializers.IntegerField(source="registrations_count", default=0, read_only=True)
    kyc_rule_name = serializers.CharField(source="kyc_rule.name", default="", read_only=True)

    class Meta:
        model = SalesLink
        fields = ["id", "owner", "owner_name", "name", "link", "option", "active", "kyc_rule", "kyc_rule_name", "limits", "clicks", "registrations", "created_at"]
        read_only_fields = ["clicks"]
        extra_kwargs = {"owner": {"required": False}}

    def get_link(self, obj):
        return link_url("sales", obj.code)
