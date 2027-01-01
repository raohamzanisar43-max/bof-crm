from rest_framework import serializers

from .models import PammLink, PammPeriod


class PammLinkSerializer(serializers.ModelSerializer):
    client = serializers.IntegerField(source="investor_account.client_id", read_only=True)
    client_name = serializers.CharField(source="investor_account.client.name", default="", read_only=True)
    login = serializers.CharField(source="investor_account.login", read_only=True)
    trader_login = serializers.CharField(source="trader_account.login", read_only=True)
    type_name = serializers.CharField(source="investor_account.account_type.name", default="", read_only=True)
    platform_name = serializers.CharField(source="investor_account.platform.name", read_only=True)
    balance = serializers.DecimalField(source="investor_account.balance", max_digits=18, decimal_places=2, read_only=True)
    equity = serializers.DecimalField(source="investor_account.equity", max_digits=18, decimal_places=2, read_only=True)

    class Meta:
        model = PammLink
        fields = [
            "id", "trader_account", "trader_login", "investor_account", "client", "client_name", "login", "type_name", "platform_name", "balance",
            "equity", "factor", "performance_fee", "active", "linked_at", "unlinked_at",
        ]


class PammPeriodSerializer(serializers.ModelSerializer):
    login = serializers.CharField(source="link.investor_account.login", read_only=True)
    profit = serializers.SerializerMethodField()

    class Meta:
        model = PammPeriod
        fields = ["id", "link", "login", "start_date", "end_date", "start_equity", "end_equity", "net_funding", "profit", "commission", "swaps", "fee_percent", "fee"]

    def get_profit(self, obj):
        return None if obj.end_equity is None else str(obj.end_equity - obj.start_equity - obj.net_funding)
