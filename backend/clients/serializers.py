from django.utils import timezone
from rest_framework import serializers

from .models import (
    ActivityLog, Application, Client, Comment, Communication, Document, LeadList, Reminder, SearchProfile, Tag, TagLog,
)

ALLOWED_UPLOADS = ("jpg", "jpeg", "png", "pdf")


def check_upload(file):
    if file and (file.size > 10 * 1024 * 1024 or file.name.rsplit(".", 1)[-1].lower() not in ALLOWED_UPLOADS):
        raise serializers.ValidationError("We accept JPEG, PNG, JPG and PDF, not exceeding 10 MB.")
    return file


class TagSerializer(serializers.ModelSerializer):
    owner_name = serializers.CharField(source="owner.name", default="", read_only=True)
    clients_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Tag
        fields = ["id", "name", "group_name", "color", "owner", "owner_name", "show_by_default", "clients_count", "created_at"]
        read_only_fields = ["owner"]


class TagLogSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.name", default="", read_only=True)

    class Meta:
        model = TagLog
        fields = ["id", "created_at", "created_by_name", "note"]


class ClientListSerializer(serializers.ModelSerializer):
    name = serializers.CharField(read_only=True)
    country_name = serializers.CharField(source="country.name", default="", read_only=True)
    country_symbol = serializers.CharField(source="country.symbol", default="", read_only=True)
    city_name = serializers.CharField(source="city.name", default="", read_only=True)
    manager_name = serializers.CharField(source="manager.name", default="", read_only=True)
    campaign_name = serializers.CharField(source="ib_campaign.name", default="", read_only=True)
    referred_by = serializers.CharField(source="ib_parent.name", default="", read_only=True)
    whitelabel_status = serializers.CharField(source="whitelabel.status", default="", read_only=True)
    has_reminder = serializers.BooleanField(read_only=True)
    has_referrals = serializers.BooleanField(read_only=True)
    has_pamm_accounts = serializers.BooleanField(read_only=True)
    has_pamm_investor_accounts = serializers.BooleanField(read_only=True)
    is_funded = serializers.SerializerMethodField()
    is_referral = serializers.SerializerMethodField()
    has_logged_in = serializers.SerializerMethodField()
    tag_names = serializers.SerializerMethodField()

    class Meta:
        model = Client
        fields = [
            "id", "name", "first_name", "middle_name", "last_name", "referred_by", "email", "phone", "second_phone",
            "country_name", "country_symbol", "city_name", "manager_name", "has_reminder", "state", "lead_status", "client_status",
            "whitelabel_status", "is_funded", "is_trader", "has_referrals", "is_ib", "campaign_name", "is_referral",
            "has_pamm_accounts", "has_pamm_investor_accounts", "creation_method", "first_deposit_at", "first_deposit_amount",
            "first_deposit_currency", "first_login", "last_login", "has_logged_in", "source", "tag_names", "created_at", "deleted",
        ]

    def get_is_funded(self, obj):
        return obj.first_deposit_at is not None

    def get_is_referral(self, obj):
        return obj.ib_parent_id is not None

    def get_has_logged_in(self, obj):
        return obj.first_login is not None

    def get_tag_names(self, obj):
        return ", ".join(t.name for t in obj.tags.all())


class ClientSerializer(ClientListSerializer):
    sales_status_by = serializers.CharField(source="sales_status_set_by.name", default="", read_only=True)
    verified_by_name = serializers.CharField(source="verified_by.name", default="Auto", read_only=True)
    ib_stats = serializers.SerializerMethodField()
    open_platform = serializers.IntegerField(write_only=True, required=False, allow_null=True)

    class Meta:
        model = Client
        fields = ClientListSerializer.Meta.fields + [
            "country", "city", "language", "time_zone", "company_info", "category", "second_email", "telegram_id", "promo_code",
            "preferred_time_of_day", "skype", "preferred_contact_method", "r_country", "r_city", "address", "zipcode",
            "portal_access", "portal_2fa_enabled", "sales_status", "sales_status_by", "sales_status_set_on", "client_type",
            "manager", "assigned_on", "subsidiary", "tags", "is_test_profile", "max_allowed_tasks", "wallet_enabled", "disabled",
            "kyc_rule", "verified", "verification_method", "verified_by_name", "verified_on", "dttuk", "pamm_split", "ib_partner",
            "expert_trader", "experts_follower", "ib_parent", "ib_campaign", "ib_can_request", "ib_reporting", "is_pamm_trader",
            "pamm_campaign", "performance_fee", "converted_on", "last_trade_closed", "ib_stats", "open_platform",
        ]
        read_only_fields = [
            "state", "client_status", "deleted", "disabled", "verified", "verification_method", "verified_on", "first_deposit_at",
            "first_deposit_amount", "first_deposit_currency", "first_login", "last_login", "converted_on", "last_trade_closed",
            "assigned_on", "sales_status_set_on", "portal_access", "portal_2fa_enabled", "is_ib", "creation_method",
        ]

    def get_ib_stats(self, obj):
        month = timezone.localdate().replace(day=1)
        referrals = obj.referrals.filter(deleted=False)
        return {
            "active_links": obj.ib_links.filter(active=True).count(), "referrals": referrals.count(),
            "referrals_month": referrals.filter(created_at__date__gte=month).count(),
        }

    def validate_ib_parent(self, parent):
        if parent and self.instance:
            node, hops = parent, 0
            while node and hops < 50:
                if node.pk == self.instance.pk:
                    raise serializers.ValidationError("This would create a loop in the IB tree.")
                node, hops = node.ib_parent, hops + 1
        if parent and not parent.is_ib:
            raise serializers.ValidationError("The selected client is not an IB.")
        return parent


class ActivityLogSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.name", default="Not Available / Or Automated", read_only=True)

    class Meta:
        model = ActivityLog
        fields = ["id", "client", "task", "created_by_name", "note", "created_at"]


class CommentSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.name", default="", read_only=True)

    class Meta:
        model = Comment
        fields = ["id", "client", "created_by_name", "text", "created_at"]


class ReminderSerializer(serializers.ModelSerializer):
    client_name = serializers.CharField(source="client.name", read_only=True)
    email = serializers.CharField(source="client.email", read_only=True)
    phone = serializers.CharField(source="client.phone", read_only=True)
    client_type = serializers.CharField(source="client.client_type", read_only=True)
    tags = serializers.SerializerMethodField()
    remind_to_name = serializers.CharField(source="remind_to.name", read_only=True)
    created_by_name = serializers.CharField(source="created_by.name", default="", read_only=True)
    outcome_type_name = serializers.CharField(source="outcome_type.name", default="", read_only=True)
    outcome_status_name = serializers.CharField(source="outcome_status.name", default="", read_only=True)
    reminder_date = serializers.DateTimeField(source="remind_at", format="%Y-%m-%d", read_only=True)
    reminder_time = serializers.DateTimeField(source="remind_at", format="%H:%M", read_only=True)
    outcome_date = serializers.DateTimeField(source="outcome_at", format="%Y-%m-%d", read_only=True)
    outcome_time = serializers.DateTimeField(source="outcome_at", format="%H:%M", read_only=True)

    class Meta:
        model = Reminder
        fields = [
            "id", "client", "client_name", "email", "phone", "client_type", "tags", "remind_to", "remind_to_name",
            "created_by_name", "remind_at", "reminder_date", "reminder_time", "time_zone", "topic", "note", "status", "outcome",
            "outcome_type", "outcome_type_name", "outcome_status", "outcome_status_name", "outcome_date", "outcome_time", "created_at",
        ]
        read_only_fields = ["status"]

    def get_tags(self, obj):
        return ", ".join(t.name for t in obj.client.tags.all())


class CommunicationSerializer(serializers.ModelSerializer):
    initiated_by_name = serializers.CharField(source="initiated_by.name", default="", read_only=True)
    attachment = serializers.FileField(required=False, write_only=True, validators=[check_upload])

    class Meta:
        model = Communication
        fields = [
            "id", "client", "email_type", "subject", "body", "cc", "bcc", "attachment", "from_email", "initiated_by_name", "sent",
            "sent_number", "created_at",
        ]
        read_only_fields = ["from_email", "sent", "sent_number"]


class DocumentSerializer(serializers.ModelSerializer):
    client_name = serializers.CharField(source="client.name", read_only=True)
    company = serializers.CharField(source="client.company_info", read_only=True)
    type_name = serializers.CharField(source="type.name", read_only=True)
    task_status = serializers.CharField(source="task.status", default="", read_only=True)
    approved_by = serializers.SerializerMethodField()
    approved_date = serializers.SerializerMethodField()
    file = serializers.FileField(validators=[check_upload])
    back_file = serializers.FileField(required=False, validators=[check_upload])

    class Meta:
        model = Document
        fields = [
            "id", "client", "client_name", "company", "type", "type_name", "task", "task_status", "title", "file", "back_file",
            "status", "expiry_date", "document_number", "country_of_issue", "country", "city", "address", "last_4_digits", "created_at",
            "approved_by", "approved_date",
        ]
        read_only_fields = ["status", "task"]

    def _approval(self, obj):
        return obj.task if obj.status == Document.Status.APPROVED and obj.task else None

    def get_approved_by(self, obj):
        task = self._approval(obj)
        return task.processed_by.name if task and task.processed_by else ""

    def get_approved_date(self, obj):
        task = self._approval(obj)
        return task.processed_at.strftime("%Y-%m-%d %H:%M:%S") if task and task.processed_at else ""

    def validate(self, attrs):
        kind = attrs.get("type") or getattr(self.instance, "type", None)
        if kind and not self.instance:
            missing = {f: "This field is required." for f in kind.required_fields if f in self.fields and not attrs.get(f)}
            if missing:
                raise serializers.ValidationError(missing)
        return attrs


class ApplicationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Application
        fields = ["id", "client", "task", "personal", "funding", "experience", "status", "submitted_at"]
        read_only_fields = ["task", "status", "submitted_at"]


class SearchProfileSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.name", read_only=True)

    class Meta:
        model = SearchProfile
        fields = ["id", "name", "description", "tags", "filters", "created_at", "created_by_name"]


class LeadListSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.name", default="", read_only=True)
    clients_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = LeadList
        fields = ["id", "created_at", "created_by_name", "name", "clients_count"]
