from django.conf import settings
from django.db import models

USER = settings.AUTH_USER_MODEL


class Tag(models.Model):
    name = models.CharField(max_length=100, unique=True)
    group_name = models.CharField(max_length=100, blank=True)
    color = models.CharField(max_length=20, default="#458bc4")
    owner = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="tags")
    show_by_default = models.BooleanField(default=True)
    deleted = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class TagLog(models.Model):
    created_by = models.ForeignKey(USER, null=True, on_delete=models.SET_NULL)
    note = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class LeadList(models.Model):
    name = models.CharField(max_length=150)
    created_by = models.ForeignKey(USER, null=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class Client(models.Model):
    class State(models.TextChoices):
        LEAD = "Lead"
        CLIENT = "Client"
        TRADER = "Trader"
        IB = "IB"
        IB_TRADER = "IB Trader"
        PAMM = "PAMM"

    class LeadStatus(models.TextChoices):
        NONE = "None"
        DEAD = "Dead"
        NOT_INTERESTED = "Not Interested"
        BAD_DATA = "Bad Data"
        IN_PROGRESS = "In Progress"
        FOLLOW_UP = "Follow Up"
        LAPSED = "Lapsed"
        INTERESTED = "Interested"
        LEAD = "Lead"

    class ClientStatus(models.TextChoices):
        NEW = "New"
        IN_KYC = "inKYC"
        VERIFIED = "Verified"
        NOT_FUNDED = "Not Funded"
        FUNDED = "Funded"
        TRADER = "Trader"
        ACTIVE = "Active"
        INACTIVE = "Inactive"
        TEST = "Test"
        DELETED = "Deleted"

    class Category(models.TextChoices):
        INDIVIDUAL = "Individual"
        CORPORATE = "Corporate"

    class Type(models.TextChoices):
        IB = "IB"
        WHITELABEL = "Whitelabel"
        INDIVIDUAL = "Individual"

    # personal
    first_name = models.CharField(max_length=100)
    middle_name = models.CharField(max_length=100, blank=True)
    last_name = models.CharField(max_length=100)
    country = models.ForeignKey("company.Country", null=True, blank=True, on_delete=models.SET_NULL, related_name="clients")
    city = models.ForeignKey("company.City", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    language = models.ForeignKey("company.Language", null=True, blank=True, on_delete=models.SET_NULL)
    time_zone = models.CharField(max_length=64, blank=True)
    company_info = models.CharField(max_length=200, blank=True)
    category = models.CharField(max_length=12, choices=Category.choices, default=Category.INDIVIDUAL)
    # contact
    email = models.EmailField(unique=True)
    second_email = models.EmailField(blank=True)
    phone = models.CharField(max_length=40, blank=True)
    second_phone = models.CharField(max_length=40, blank=True)
    telegram_id = models.CharField(max_length=60, blank=True)
    promo_code = models.CharField(max_length=60, blank=True)
    preferred_time_of_day = models.CharField(max_length=60, blank=True)
    skype = models.CharField(max_length=100, blank=True)
    preferred_contact_method = models.CharField(max_length=60, blank=True)
    # residence
    r_country = models.ForeignKey("company.Country", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    r_city = models.ForeignKey("company.City", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    address = models.CharField(max_length=255, blank=True)
    zipcode = models.CharField(max_length=20, blank=True)
    # portal
    portal_access = models.BooleanField(default=False)
    portal_password = models.CharField(max_length=128, blank=True)  # hashed with make_password
    portal_2fa_enabled = models.BooleanField(default=False)
    # internal
    state = models.CharField(max_length=12, choices=State.choices, default=State.CLIENT, db_index=True)
    lead_status = models.CharField(max_length=20, choices=LeadStatus.choices, default=LeadStatus.NONE)
    client_status = models.CharField(max_length=20, choices=ClientStatus.choices, default=ClientStatus.NEW)
    sales_status = models.ForeignKey("company.Lookup", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    sales_status_set_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    sales_status_set_on = models.DateTimeField(null=True, blank=True)
    client_type = models.CharField(max_length=12, choices=Type.choices, default=Type.INDIVIDUAL)
    manager = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="clients")
    assigned_on = models.DateTimeField(null=True, blank=True)
    subsidiary = models.CharField(max_length=120, blank=True)
    source = models.CharField(max_length=120, blank=True)
    creation_method = models.CharField(max_length=40, default="CRM")
    lead_list = models.ForeignKey(LeadList, null=True, blank=True, on_delete=models.SET_NULL, related_name="clients")
    tags = models.ManyToManyField(Tag, blank=True, related_name="clients")
    is_test_profile = models.BooleanField(default=False)
    is_trader = models.BooleanField(default=False)
    max_allowed_tasks = models.PositiveIntegerField(default=5)
    wallet_enabled = models.BooleanField(default=True)
    disabled = models.BooleanField(default=False)
    deleted = models.BooleanField(default=False)
    # kyc
    kyc_rule = models.ForeignKey("company.KYCRule", null=True, blank=True, on_delete=models.SET_NULL)
    verified = models.BooleanField(default=False)
    verification_method = models.CharField(max_length=40, blank=True)
    verified_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    verified_on = models.DateTimeField(null=True, blank=True)
    # special variables
    dttuk = models.BooleanField("DTTUK", default=False)
    pamm_split = models.BooleanField(default=False)
    ib_partner = models.BooleanField("Broker Partner", default=False)
    expert_trader = models.BooleanField(default=False)
    experts_follower = models.BooleanField(default=False)
    # IB / PAMM
    is_ib = models.BooleanField(default=False)
    ib_parent = models.ForeignKey("self", null=True, blank=True, on_delete=models.SET_NULL, related_name="referrals")
    ib_campaign = models.ForeignKey("ibs.Campaign", null=True, blank=True, on_delete=models.SET_NULL, related_name="clients")
    ib_can_request = models.BooleanField(default=False)
    ib_reporting = models.BooleanField(default=False)
    is_pamm_trader = models.BooleanField(default=False)
    pamm_campaign = models.CharField(max_length=100, blank=True)
    performance_fee = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    # journey
    converted_on = models.DateTimeField(null=True, blank=True)
    first_deposit_at = models.DateTimeField(null=True, blank=True)
    first_deposit_amount = models.DecimalField(max_digits=18, decimal_places=2, null=True, blank=True)
    first_deposit_currency = models.CharField(max_length=10, blank=True)
    first_login = models.DateTimeField(null=True, blank=True)
    last_login = models.DateTimeField(null=True, blank=True)
    last_trade_closed = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    created_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["-id"]

    @property
    def name(self):
        return " ".join(p for p in (self.first_name, self.middle_name, self.last_name) if p)

    def __str__(self):
        return f"{self.name} ({self.pk})"


class ActivityLog(models.Model):
    client = models.ForeignKey(Client, null=True, blank=True, on_delete=models.CASCADE, related_name="logs")
    task = models.ForeignKey("tasks.Task", null=True, blank=True, on_delete=models.SET_NULL, related_name="logs")
    created_by = models.ForeignKey(USER, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    note = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]


class Comment(models.Model):
    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name="comments")
    created_by = models.ForeignKey(USER, null=True, on_delete=models.SET_NULL)
    text = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class Reminder(models.Model):
    class Status(models.TextChoices):
        PENDING = "Pending"
        COMPLETED = "Completed"
        DELETED = "Deleted"
        AUTO_REMOVED = "Auto Removed"

    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name="reminders")
    remind_to = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="reminders")
    created_by = models.ForeignKey(USER, null=True, on_delete=models.SET_NULL, related_name="+")
    remind_at = models.DateTimeField(db_index=True)
    time_zone = models.CharField(max_length=64, default="UTC")
    topic = models.CharField(max_length=200, blank=True)
    note = models.TextField(blank=True)
    status = models.CharField(max_length=15, choices=Status.choices, default=Status.PENDING)
    outcome_type = models.ForeignKey("company.Lookup", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    outcome_status = models.ForeignKey("company.Lookup", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    outcome = models.TextField(blank=True)
    outcome_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["remind_at"]


class Communication(models.Model):
    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name="communications")
    email_type = models.ForeignKey("company.EmailType", null=True, blank=True, on_delete=models.SET_NULL)
    subject = models.CharField(max_length=200)
    body = models.TextField()
    cc = models.CharField(max_length=255, blank=True)
    bcc = models.CharField(max_length=255, blank=True)
    from_email = models.CharField(max_length=200, blank=True)
    attachment = models.FileField(upload_to="emails/", blank=True)
    initiated_by = models.ForeignKey(USER, null=True, on_delete=models.SET_NULL)
    sent = models.BooleanField(default=False)
    sent_number = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class Document(models.Model):
    class Status(models.TextChoices):
        PENDING = "Pending"
        APPROVED = "Approved"
        REJECTED = "Rejected"
        CANCELED = "Canceled"

    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name="documents")
    type = models.ForeignKey("company.DocumentType", on_delete=models.PROTECT)
    task = models.OneToOneField("tasks.Task", null=True, blank=True, on_delete=models.SET_NULL, related_name="document")
    title = models.CharField(max_length=150, blank=True)
    file = models.FileField(upload_to="documents/%Y/%m/")
    back_file = models.FileField(upload_to="documents/%Y/%m/", blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    expiry_date = models.DateField(null=True, blank=True)
    document_number = models.CharField(max_length=80, blank=True)
    country_of_issue = models.ForeignKey("company.Country", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    country = models.ForeignKey("company.Country", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    city = models.ForeignKey("company.City", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    address = models.CharField(max_length=255, blank=True)
    last_4_digits = models.CharField(max_length=4, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class Application(models.Model):
    class Status(models.TextChoices):
        INCOMPLETE = "Incomplete"
        SUBMITTED = "Submitted"
        APPROVED = "Approved"
        REJECTED = "Rejected"

    client = models.OneToOneField(Client, on_delete=models.CASCADE, related_name="application")
    task = models.OneToOneField("tasks.Task", null=True, blank=True, on_delete=models.SET_NULL, related_name="application")
    personal = models.JSONField(default=dict, blank=True)
    funding = models.JSONField(default=dict, blank=True)
    experience = models.JSONField(default=dict, blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.INCOMPLETE)
    submitted_at = models.DateTimeField(null=True, blank=True)


class SearchProfile(models.Model):
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    tags = models.JSONField(default=list, blank=True)
    filters = models.JSONField(default=dict)
    created_by = models.ForeignKey(USER, on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
