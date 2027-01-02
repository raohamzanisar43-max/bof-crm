from django.conf import settings
from django.db import models
from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver


class PortalSession(models.Model):
    """One signed-in browser. Every request checks it, so a sign-out or password change works at once."""

    client = models.ForeignKey("clients.Client", on_delete=models.CASCADE, related_name="portal_sessions")
    # Set when an employee opened the portal from the CRM ("View Client Portal")
    employee = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.CASCADE, related_name="+")
    can_write = models.BooleanField(default=True)
    refresh_hash = models.CharField(max_length=64, unique=True)  # sha256, the token itself is never stored
    ip = models.GenericIPAddressField(null=True, blank=True)
    revoked = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()

    class Meta:
        ordering = ["-id"]


class DepositInstruction(models.Model):
    """What a client must know to pay with a manual method: bank details, wallet address, reference."""

    method = models.OneToOneField("company.DocumentType", on_delete=models.CASCADE, related_name="deposit_instruction")
    text = models.TextField()

    def __str__(self):
        return self.method.name


class EmailCode(models.Model):
    """The code that proves an email address before registration (Config > Access > Verification Before Registration)."""

    email = models.EmailField(unique=True)
    code_hash = models.CharField(max_length=64)
    sent_count = models.PositiveSmallIntegerField(default=0)
    tries = models.PositiveSmallIntegerField(default=0)
    sent_at = models.DateTimeField()


class TwoFactor(models.Model):
    """Authenticator app of a client. An employee resets a lost phone by deleting this row in the admin."""

    client = models.OneToOneField("clients.Client", on_delete=models.CASCADE, related_name="portal_two_factor")
    secret = models.CharField(max_length=64, blank=True)
    pending = models.CharField(max_length=64, blank=True)
    last_step = models.PositiveBigIntegerField(default=0)  # a code is accepted once

    class Meta:
        verbose_name = "two-factor login"

    def __str__(self):
        return str(self.client)


@receiver([post_save, post_delete], sender=TwoFactor)
def show_two_factor_in_crm(sender, instance, signal, **kwargs):
    enabled = signal is post_save and bool(instance.secret)
    type(instance.client).objects.filter(pk=instance.client_id).update(portal_2fa_enabled=enabled)
