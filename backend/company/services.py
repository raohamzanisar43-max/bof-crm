import smtplib
from zoneinfo import available_timezones

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from .models import BlacklistedIP, Setting

ACTIVE, YES = "Active", "Yes"
DEFAULTS = {
    # Company
    "company_name": "", "smtp_name": "", "smtp_email": "", "smtp_host": "", "smtp_port": 587, "smtp_encryption": "tls",
    "smtp_password": "", "session_life_time": 10800, "session_check_interval": 400, "rebate_issues_email": "",
    "pamm_split_notification_to": "", "ops_issues_email": "", "max_allowed_pending_tasks": 5,
    # Chat
    "chat_name_txt": "", "chat_script": "", "chat_grp_id": "", "chat_language": "", "chat_country": "", "chat_enabled_btn": False,
    # Access
    "max_attempts": 5, "timeframe": 300, "verification_before_reg_enabled": "Inactive", "registration_verification_time": 60,
    "registration_verification_attempts": 3, "registration_verification_disable_link": 300, "booking_enabled": "Inactive",
    "booking_options": "A&B Book", "booking_default": "B Book", "bookinga_markup": YES, "bookinga_commission": YES,
    "bookingb_markup": YES, "bookingb_commission": YES, "wl_a_markup_rate": 0, "tec_a_markup_rate": 0, "wl_a_com_rate": 0,
    "tec_a_com_rate": 0, "wl_b_markup_rate": 0, "tec_b_markup_rate": 0, "wl_b_com_rate": 0, "tec_b_com_rate": 0,
    # ReCAPTCHA
    "recaptcha_public_key": "", "recaptcha_private_key": "", "recaptcha_global_status": "Inactive",
    "recaptcha_portal_status": "Inactive", "recaptcha_crm_status": "Inactive",
    "recaptcha_portal_registration_status": "Inactive", "recaptcha_portal_reset_password_status": "Inactive",
    "recaptcha_portal_login_status": "Inactive", "recaptcha_portal_attempts": 3, "recaptcha_portal_login_interval": 300,
    "recaptcha_portal_reset": 600, "recaptcha_crm_reset_password_status": "Inactive", "recaptcha_crm_login_status": "Inactive",
    "recaptcha_crm_attempts": 3, "recaptcha_crm_login_interval": 300, "recaptcha_crm_reset": 600,
    # Portal
    "registration_form": [
        {"name": n, "enabled": True, "required": n not in ("telegram_id", "promo_code")}
        for n in ("first_name", "last_name", "country", "phone", "language", "telegram_id", "promo_code")
    ],
    "reg_default_language": "en", "portal_password_requirements_length": 8, "portal_password_requirements_small": 1,
    "portal_password_requirements_capital": 1, "portal_password_requirements_special": 1,
    "portal_password_requirements_numbers": 1, "hide_min_deposit_portal": False, "hide_commission_portal": False,
    "hide_spread_portal": False, "hide_leverage_portal": False, "hide_contract_size_portal": False,
    # Notifications, markup, email
    "ops_tasks_notifications": [], "softfx_symbols_suffix": "", "edit_email_config": "Enabled",
    # Platforms
    "auto_approve_limit": 0,
    # Branding
    "br_ui_folder": "Classic", "br_portal_version": "New design", "br_portal_bg": "Modern", "br_brand_default_theme": "Dark",
    "br_brand_cta_style": "Button", "br_brand_show_ticker_bg": "Ticker (animated)", "br_brand_ticker_charts": "Without charts",
    "br_brand_logo_dark_white": "Original colours", "br_brand_cta_color": "#e85d04", "br_brand_cta_color_2": "#e85d04",
    "br_brand_primary_color": "#000000", "br_brand_card_bg_color": "#0f172a", "br_brand_dark_text_color": "#ffffff",
    "br_tone": "Neutral", "br_mode": "Light", "br_color_primary": "#2c3e48", "br_color_secondary": "#458bc4",
    "br_color_accent": "#e2ab3b", "br_color_buy": "#4fc55b", "br_color_sell": "#d57171",
}
SECRET_KEYS = {"smtp_password", "recaptcha_private_key"}
BRANDING_COLORS = ["br_color_primary", "br_color_secondary", "br_color_accent", "br_color_buy", "br_color_sell"]


def get_setting(key):
    row = Setting.objects.filter(key=key).first()
    return DEFAULTS[key] if row is None or row.value is None else row.value


def all_settings():
    values = {**DEFAULTS, **{s.key: s.value for s in Setting.objects.all() if s.key in DEFAULTS and s.value is not None}}
    for key in SECRET_KEYS:  # never send secrets back to the browser
        values[key] = "********" if values[key] else ""
    return values


@transaction.atomic
def save_settings(data):
    unknown = [k for k in data if k not in DEFAULTS]
    if unknown:
        raise ValidationError({k: "Unknown setting." for k in unknown})
    for key, value in data.items():
        if key in SECRET_KEYS and value == "********":
            continue
        default = DEFAULTS[key]
        if isinstance(default, (int, float)) and not isinstance(default, bool):
            try:
                value = float(value)
            except (TypeError, ValueError):
                raise ValidationError({key: "Enter a number."})
            if value < 0:
                raise ValidationError({key: "Must be 0 or more."})
            value = int(value) if value.is_integer() else value
        Setting.objects.update_or_create(key=key, defaults={"value": value})


def reset_branding_colors():
    Setting.objects.filter(key__in=BRANDING_COLORS).delete()


def ip_is_blacklisted(ip, side):
    row = BlacklistedIP.objects.filter(ip=ip, side__in=[side, "both"]).first() if ip else None
    if row:
        setattr(row, f"last_{side}_attempt", timezone.now())
        row.save()
    return row is not None


def test_smtp():
    host, port = get_setting("smtp_host"), int(get_setting("smtp_port"))
    if not host:
        raise ValidationError({"smtp_host": "Set the SMTP host first."})
    encryption = str(get_setting("smtp_encryption")).lower()
    try:
        connection = (smtplib.SMTP_SSL if encryption == "ssl" else smtplib.SMTP)(host, port, timeout=10)
        with connection as smtp:
            if encryption == "tls":
                smtp.starttls()
            if get_setting("smtp_password"):
                smtp.login(get_setting("smtp_email"), get_setting("smtp_password"))
    except (OSError, smtplib.SMTPException) as exc:
        raise ValidationError(f"SMTP test failed: {exc}")


def reorder(queryset, ids, field="ordering"):
    rows = {r.pk: r for r in queryset.filter(pk__in=ids)}
    if len(rows) != len(set(ids)):
        raise ValidationError({"ids": "Unknown or repeated id."})
    for position, pk in enumerate(ids, start=1):
        setattr(rows[pk], field, position)
    queryset.model.objects.bulk_update(rows.values(), [field])


def time_zones():
    return sorted(z for z in available_timezones() if "/" in z and not z.startswith(("Etc/", "SystemV/", "posix/", "right/")))
