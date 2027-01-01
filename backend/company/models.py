from django.db import models


class Country(models.Model):
    name = models.CharField(max_length=100)
    symbol = models.CharField(max_length=2, blank=True)
    phone_code = models.CharField(max_length=20, blank=True)
    region = models.CharField(max_length=40, blank=True)
    enabled = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "countries"

    def __str__(self):
        return self.name


class City(models.Model):
    name = models.CharField(max_length=120)
    country = models.ForeignKey(Country, on_delete=models.CASCADE, related_name="cities")

    class Meta:
        ordering = ["name"]
        verbose_name_plural = "cities"

    def __str__(self):
        return self.name


class Region(models.Model):
    name = models.CharField(max_length=40, unique=True)

    class Meta:
        ordering = ["name"]


class Language(models.Model):
    code = models.CharField(max_length=5, unique=True)
    full_name = models.CharField(max_length=40)
    enabled = models.BooleanField(default=True)

    def __str__(self):
        return self.full_name


class Currency(models.Model):
    name = models.CharField(max_length=10, unique=True)
    description = models.CharField(max_length=100, blank=True)
    enabled = models.BooleanField(default=True)
    created_by = models.CharField(max_length=150, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    edited_by = models.CharField(max_length=150, blank=True)
    edited_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "currencies"

    def __str__(self):
        return self.name


class Setting(models.Model):
    """One field of the Configuration / Branding / Platforms pages. Defaults are in services.DEFAULTS."""

    key = models.CharField(max_length=80, unique=True)
    value = models.JSONField(null=True, blank=True)


class CompanyImage(models.Model):
    slot = models.PositiveSmallIntegerField(unique=True)
    file = models.ImageField(upload_to="company/")


class DocumentType(models.Model):
    """Payment methods and client documents share one table, as in the old CRM."""

    class Form(models.TextChoices):
        DOCUMENT = "document"
        PAYMENT = "payment"

    class UsedAs(models.TextChoices):
        DEPOSIT = "Deposit"
        WITHDRAWAL = "Withdrawal"
        BOTH = "Both"

    name = models.CharField(max_length=100)
    alias = models.CharField(max_length=100, blank=True)
    form_type = models.CharField(max_length=10, choices=Form.choices, default=Form.PAYMENT)
    sub_type = models.CharField(max_length=100, blank=True)
    used_as = models.CharField(max_length=10, choices=UsedAs.choices, default=UsedAs.BOTH)
    ordering = models.PositiveIntegerField(default=0)
    enabled = models.BooleanField(default=True)
    test_mode = models.BooleanField(default=False)
    notify_ops_by_email = models.BooleanField(default=False)
    required_fields = models.JSONField(default=list, blank=True)
    deleted = models.BooleanField(default=False)

    class Meta:
        ordering = ["ordering", "id"]

    def __str__(self):
        return self.name


class KYCRule(models.Model):
    name = models.CharField(max_length=100)
    enabled = models.BooleanField(default=True)
    is_default = models.BooleanField(default=False)
    is_special_link = models.BooleanField(default=False)
    countries = models.ManyToManyField(Country, blank=True)
    requirements = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    deleted = models.BooleanField(default=False)

    def __str__(self):
        return self.name


class EmailType(models.Model):
    class Trigger(models.TextChoices):
        AUTO = "Auto"
        MANUAL = "Manual - Sales"

    name = models.CharField(max_length=100)
    trigger = models.CharField(max_length=20, choices=Trigger.choices, default=Trigger.MANUAL)
    enabled = models.BooleanField(default=True)
    language = models.ForeignKey(Language, null=True, blank=True, on_delete=models.SET_NULL)
    subject = models.CharField(max_length=200, blank=True)
    body = models.TextField(blank=True)

    def __str__(self):
        return self.name


class EmailDefault(models.Model):
    name = models.CharField(max_length=100, unique=True)
    value = models.TextField(blank=True)
    description = models.CharField(max_length=255, blank=True)


class BlacklistedIP(models.Model):
    class Side(models.TextChoices):
        PORTAL = "portal"
        CRM = "crm"
        BOTH = "both"

    ip = models.GenericIPAddressField(unique=True)
    side = models.CharField(max_length=10, choices=Side.choices, default=Side.BOTH)
    created_at = models.DateTimeField(auto_now_add=True)
    last_portal_attempt = models.DateTimeField(null=True, blank=True)
    last_crm_attempt = models.DateTimeField(null=True, blank=True)


class Whitelabel(models.Model):
    client = models.OneToOneField("clients.Client", null=True, blank=True, on_delete=models.SET_NULL, related_name="whitelabel")
    name = models.CharField(max_length=120)
    managed = models.BooleanField(default=False)
    status = models.CharField(max_length=20, default="Independent")

    def __str__(self):
        return self.name


class ChatSetting(models.Model):
    whitelabel = models.OneToOneField(Whitelabel, on_delete=models.CASCADE, related_name="chat")
    chat_name = models.CharField(max_length=100, blank=True)
    group_id = models.CharField(max_length=50, blank=True)
    language = models.ForeignKey(Language, null=True, blank=True, on_delete=models.SET_NULL)
    country = models.ForeignKey(Country, null=True, blank=True, on_delete=models.SET_NULL)
    enabled = models.BooleanField(default=True)


class Lookup(models.Model):
    """Editable status lists: outcome status, outcome type, sales status."""

    kind = models.CharField(max_length=40, db_index=True)
    name = models.CharField(max_length=80)
    color = models.CharField(max_length=20, blank=True)
    ordering = models.PositiveIntegerField(default=0)
    deleted = models.BooleanField(default=False)

    class Meta:
        ordering = ["kind", "ordering", "id"]

    def __str__(self):
        return f"{self.kind}: {self.name}"
