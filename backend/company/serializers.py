from rest_framework import serializers

from .models import (
    BlacklistedIP, ChatSetting, City, CompanyImage, Country, Currency, DocumentType, EmailDefault, EmailType, KYCRule,
    Language, Lookup, Region, Whitelabel,
)

IMAGE_RULES = {1: (200, "PNG"), 2: (200, "PNG"), 3: (200, "PNG"), 4: (200, "JPEG"), 5: (200, "PNG"), 6: (200, "PNG"), 7: (200, "PNG"), 8: (2048, None)}


class CountrySerializer(serializers.ModelSerializer):
    total_cities = serializers.IntegerField(read_only=True)

    class Meta:
        model = Country
        fields = ["id", "name", "symbol", "phone_code", "region", "enabled", "total_cities"]


class CitySerializer(serializers.ModelSerializer):
    country_name = serializers.CharField(source="country.name", read_only=True)
    region = serializers.CharField(source="country.region", read_only=True)

    class Meta:
        model = City
        fields = ["id", "name", "country", "country_name", "region"]


class RegionSerializer(serializers.ModelSerializer):
    total_countries = serializers.SerializerMethodField()

    class Meta:
        model = Region
        fields = ["id", "name", "total_countries"]

    def get_total_countries(self, obj):
        return Country.objects.filter(region=obj.name).count()


class LanguageSerializer(serializers.ModelSerializer):
    class Meta:
        model = Language
        fields = ["id", "code", "full_name", "enabled"]


class CurrencySerializer(serializers.ModelSerializer):
    class Meta:
        model = Currency
        fields = ["id", "name", "description", "enabled", "created_by", "created_at", "edited_by", "edited_at"]
        read_only_fields = ["created_by", "edited_by"]


class CompanyImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = CompanyImage
        fields = ["id", "slot", "file"]
        extra_kwargs = {"slot": {"validators": []}}

    def validate(self, attrs):
        rule = IMAGE_RULES.get(attrs["slot"])
        if not rule:
            raise serializers.ValidationError({"slot": "Unknown image slot."})
        size, kind = rule
        if attrs["file"].size > size * 1024:
            raise serializers.ValidationError({"file": f"Max {size} KB."})
        found = attrs["file"].image.format
        if found not in ([kind] if kind else ["PNG", "JPEG"]):
            raise serializers.ValidationError({"file": f"Use a {kind or 'PNG or JPEG'} image."})
        return attrs


class DocumentTypeSerializer(serializers.ModelSerializer):
    status = serializers.SerializerMethodField()

    class Meta:
        model = DocumentType
        fields = [
            "id", "name", "alias", "form_type", "sub_type", "used_as", "ordering", "enabled", "status", "test_mode",
            "notify_ops_by_email", "required_fields",
        ]

    def get_status(self, obj):
        return "Enabled" if obj.enabled else "Disabled"


class KYCRuleSerializer(serializers.ModelSerializer):
    country_names = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()

    class Meta:
        model = KYCRule
        fields = [
            "id", "name", "enabled", "status", "is_default", "is_special_link", "countries", "country_names",
            "requirements", "created_at",
        ]

    def get_country_names(self, obj):
        return ", ".join(c.name for c in obj.countries.all()) or "All"

    def get_status(self, obj):
        return "Enabled" if obj.enabled else "Disabled"


class EmailTypeSerializer(serializers.ModelSerializer):
    status = serializers.SerializerMethodField()

    class Meta:
        model = EmailType
        fields = ["id", "name", "trigger", "enabled", "status", "language", "subject", "body"]

    def get_status(self, obj):
        return "Enabled" if obj.enabled else "Disabled"


class EmailDefaultSerializer(serializers.ModelSerializer):
    class Meta:
        model = EmailDefault
        fields = ["id", "name", "value", "description"]


class BlacklistedIPSerializer(serializers.ModelSerializer):
    class Meta:
        model = BlacklistedIP
        fields = ["id", "ip", "side", "created_at", "last_portal_attempt", "last_crm_attempt"]
        read_only_fields = ["last_portal_attempt", "last_crm_attempt"]


class WhitelabelSerializer(serializers.ModelSerializer):
    client_name = serializers.CharField(source="client.name", default="", read_only=True)
    pending_tasks = serializers.SerializerMethodField()

    class Meta:
        model = Whitelabel
        fields = ["id", "client", "client_name", "name", "managed", "status", "pending_tasks"]

    def get_pending_tasks(self, obj):
        from tasks.models import Task

        return f"PENDING: {Task.objects.filter(client_id=obj.client_id, status__in=Task.OPEN).count() if obj.client_id else 0}"


class ChatSettingSerializer(serializers.ModelSerializer):
    whitelabel_name = serializers.CharField(source="whitelabel.name", read_only=True)
    client = serializers.IntegerField(source="whitelabel.client_id", read_only=True)
    status = serializers.SerializerMethodField()

    class Meta:
        model = ChatSetting
        fields = ["id", "whitelabel", "whitelabel_name", "client", "chat_name", "group_id", "language", "country", "enabled", "status"]

    def get_status(self, obj):
        return "Enabled" if obj.enabled else "Disabled"


class LookupSerializer(serializers.ModelSerializer):
    class Meta:
        model = Lookup
        fields = ["id", "kind", "name", "color", "ordering"]
