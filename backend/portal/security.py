"""ReCAPTCHA, email codes and two-factor login. The switches are on the CRM's Config page."""
import json
import secrets
import time
from datetime import timedelta
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import urlopen

from django.core.mail import send_mail
from django.db import transaction
from django.db.models import F
from django.utils import timezone
from django.utils.crypto import constant_time_compare, salted_hmac
from rest_framework.exceptions import Throttled, ValidationError

from accounts.models import LoginHistory
from accounts.services import new_totp_secret, totp_code
from clients.models import Client
from company.services import get_setting

from .models import EmailCode, TwoFactor

CODE_LIFETIME = timedelta(minutes=10)
CODE_TRIES = 5


# ---- ReCAPTCHA (v2 checkbox) -----------------------------------------------------------------
def captcha_on(page):
    """page: login, registration or reset_password. Without both keys it cannot work, so it stays off."""
    switches = ("recaptcha_global_status", "recaptcha_portal_status", f"recaptcha_portal_{page}_status")
    return all(get_setting(name) == "Active" for name in switches) and bool(get_setting("recaptcha_public_key") and get_setting("recaptcha_private_key"))


def login_needs_captcha(ip):
    """After "Enable After" failures within "Interval" seconds, until "Reset After" seconds have passed."""
    if not captcha_on("login"):
        return False
    count, interval, reset = (int(get_setting(f"recaptcha_portal_{key}")) for key in ("attempts", "login_interval", "reset"))
    if count < 1:
        return True
    now = timezone.now()
    times = list(LoginHistory.objects.filter(
        side="client", action="Login", success=False, ip=ip, time__gte=now - timedelta(seconds=interval + reset)).order_by("-time").values_list("time", flat=True)[:500])
    return any(
        (times[i] - times[i + count - 1]).total_seconds() <= interval and (now - times[i]).total_seconds() <= reset
        for i in range(len(times) - count + 1))


def check_captcha(token, ip):
    if not token:
        raise ValidationError({"captcha": "Confirm that you are not a robot."})
    data = urlencode({"secret": get_setting("recaptcha_private_key"), "response": str(token)[:4000], "remoteip": ip or ""}).encode()
    try:
        with urlopen("https://www.google.com/recaptcha/api/siteverify", data, timeout=8) as answer:
            valid = json.load(answer).get("success") is True
    except (URLError, OSError, ValueError):
        raise ValidationError({"captcha": "The check could not be completed. Try again."})
    if not valid:
        raise ValidationError({"captcha": "Confirm that you are not a robot."})


# ---- Email code ------------------------------------------------------------------------------
def email_code_on():
    return get_setting("verification_before_reg_enabled") == "Active"


def _hash(email, code):
    return salted_hmac("portal-email-code", f"{email}:{code}", algorithm="sha256").hexdigest()


def send_email_code(email):
    """"Resent Code Limit Time" between two codes. After "Resend Code Limit Attempts" codes, a pause of "disable after"."""
    wait, limit, pause = (int(get_setting(f"registration_verification_{key}")) for key in ("time", "attempts", "disable_link"))
    now, code = timezone.now(), f"{secrets.randbelow(10**6):06d}"
    with transaction.atomic():
        row, created = EmailCode.objects.select_for_update().get_or_create(email=email, defaults={"sent_at": now, "code_hash": _hash(email, code), "sent_count": 1})
        if not created:
            passed = (now - row.sent_at).total_seconds()
            needed = pause if row.sent_count >= max(limit, 1) else wait
            if passed < needed:
                raise Throttled(wait=needed - passed, detail="Wait before you ask for another code.")
            row.sent_count = 1 if row.sent_count >= max(limit, 1) else row.sent_count + 1
            row.code_hash, row.tries, row.sent_at = _hash(email, code), 0, now
            row.save()
    try:
        send_mail("Your verification code", f"Your verification code is {code}. It works for 10 minutes.\n\nIf you did not ask for it, ignore this email.", None, [email])
    except OSError:
        EmailCode.objects.filter(pk=row.pk).delete()
        raise ValidationError({"email": "The email could not be sent. Try again later."})


def check_email_code(email, code):
    """A try is counted before the comparison, so parallel guesses cannot get more than CODE_TRIES."""
    alive = EmailCode.objects.filter(email=email, sent_at__gte=timezone.now() - CODE_LIFETIME, tries__lt=CODE_TRIES)
    if not alive.update(tries=F("tries") + 1):
        raise ValidationError({"code": "This code has expired. Ask for a new one."})
    row = EmailCode.objects.filter(email=email).first()
    if row is None or not constant_time_compare(row.code_hash, _hash(email, str(code or "").strip())):
        raise ValidationError({"code": "The code is not valid."})


# ---- Two-factor login ------------------------------------------------------------------------
def _matching_step(secret, code):
    step, code = int(time.time() // 30), str(code or "").strip()
    return next((s for s in (step - 1, step, step + 1) if constant_time_compare(totp_code(secret, s * 30), code)), None)


def two_factor_on(client):
    return TwoFactor.objects.filter(client=client).exclude(secret="").first()


def use_code(row, code):
    """True once per code: the same code cannot be used a second time, even at the same moment."""
    step = _matching_step(row.secret, code)
    return step is not None and bool(TwoFactor.objects.filter(pk=row.pk, last_step__lt=step).update(last_step=step))


def start_two_factor(client, label):
    from urllib.parse import quote

    row, _ = TwoFactor.objects.get_or_create(client=client)
    if row.secret:
        raise ValidationError("Two-factor login is already on.")
    row.pending = new_totp_secret()
    row.save()
    issuer = quote(label or "Client Portal")
    return {"secret": row.pending, "uri": f"otpauth://totp/{issuer}:{quote(client.email)}?secret={row.pending}&issuer={issuer}"}


def enable_two_factor(client, code):
    row = TwoFactor.objects.filter(client=client).exclude(pending="").first()
    step = _matching_step(row.pending, code) if row else None
    if step is None:
        raise ValidationError({"code": "The code is not valid."})
    row.secret, row.pending, row.last_step = row.pending, "", step
    row.save()


def disable_two_factor(client, code):
    row = two_factor_on(client)
    if row is None or not use_code(row, code):
        raise ValidationError({"code": "The code is not valid."})
    row.delete()
