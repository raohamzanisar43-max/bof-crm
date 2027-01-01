import base64
import hashlib
import hmac
import secrets
import struct
import time
from datetime import timedelta
from urllib.parse import quote

from django.contrib.auth import authenticate
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import AuthenticationFailed, Throttled, ValidationError
from rest_framework_simplejwt.tokens import RefreshToken

from .models import Department, DepartmentPermission, EmployeeLog, LoginHistory, User


# ---- TOTP (RFC 6238) -------------------------------------------------------------------------
def new_totp_secret():
    return base64.b32encode(secrets.token_bytes(20)).decode()


def totp_code(secret, at=None, step=30, digits=6):
    counter = int((time.time() if at is None else at) // step)
    digest = hmac.new(base64.b32decode(secret), struct.pack(">Q", counter), hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    value = struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF
    return str(value % 10**digits).zfill(digits)


def totp_valid(secret, code, at=None):
    now = time.time() if at is None else at
    code = str(code or "").strip()
    return any(hmac.compare_digest(totp_code(secret, now + d * 30), code) for d in (-1, 0, 1))


def start_2fa(user):
    user.totp_pending = new_totp_secret()
    user.save(update_fields=["totp_pending"])
    label = quote(f"CRM:{user.username}")
    return {"secret": user.totp_pending, "uri": f"otpauth://totp/{label}?secret={user.totp_pending}&issuer=CRM"}


def enable_2fa(user, code):
    if not user.totp_pending or not totp_valid(user.totp_pending, code):
        raise ValidationError({"code": "The code is not valid."})
    user.totp_secret, user.totp_pending, user.totp_enabled = user.totp_pending, "", True
    user.save(update_fields=["totp_secret", "totp_pending", "totp_enabled"])


def disable_2fa(user, code):
    if not totp_valid(user.totp_secret, code):
        raise ValidationError({"code": "The code is not valid."})
    user.totp_secret, user.totp_enabled = "", False
    user.save(update_fields=["totp_secret", "totp_enabled"])


# ---- Login -----------------------------------------------------------------------------------
def client_ip(request):
    """REMOTE_ADDR only: a forwarded header can be forged. Let your proxy set REMOTE_ADDR."""
    return request.META.get("REMOTE_ADDR")


def login(request, username, password, code=""):
    from company.services import get_setting, ip_is_blacklisted

    ip = client_ip(request)
    if ip_is_blacklisted(ip, "crm"):
        raise AuthenticationFailed("This IP address is blocked.")
    window = timezone.now() - timedelta(seconds=int(get_setting("timeframe")))
    failures = LoginHistory.objects.filter(side="employee", success=False, ip=ip, time__gte=window).count()
    if failures >= int(get_setting("max_attempts")):
        raise Throttled(detail="Too many failed attempts. Try again later.")

    def fail(detail, **extra):
        LoginHistory.objects.create(name=username[:200], ip=ip, details=detail)
        raise AuthenticationFailed({"detail": detail, **extra})

    user = authenticate(request, username=username, password=password)
    if user is None or user.is_deleted:
        fail("Wrong username or password.")
    if user.totp_enabled and not totp_valid(user.totp_secret, code):
        if code:
            fail("Wrong authentication code.", needs_code=True)
        raise AuthenticationFailed({"detail": "Authentication code required.", "needs_code": True})
    LoginHistory.objects.create(name=user.name, subject_id=user.pk, ip=ip, success=True)
    return tokens_for(user)


def tokens_for(user):
    refresh = RefreshToken.for_user(user)
    return {"refresh": str(refresh), "access": str(refresh.access_token)}


# ---- Employees and departments ---------------------------------------------------------------
def log_employee(employee, actor, note):
    return EmployeeLog.objects.create(employee=employee, created_by=actor, note=note)


@transaction.atomic
def set_employee_status(employee, actor, active):
    if employee == actor:
        raise ValidationError("You cannot change your own status.")
    employee.is_active, employee.edited_by = active, actor
    employee.save()
    log_employee(employee, actor, f"Status changed to {'Enabled' if active else 'Disabled'}")


@transaction.atomic
def delete_employee(employee, actor):
    if employee == actor:
        raise ValidationError("You cannot delete your own account.")
    employee.is_deleted, employee.is_active, employee.edited_by = True, False, actor
    employee.save()
    log_employee(employee, actor, "Employee deleted")


@transaction.atomic
def duplicate_employee(employee, actor, username, email, password):
    if User.objects.filter(username=username).exists():
        raise ValidationError({"username": "This username is already used."})
    copy = User(
        username=username, email=email, first_name=employee.first_name, last_name=employee.last_name,
        title=employee.title, role=employee.role, supervisor=employee.supervisor,
        country=employee.country, city=employee.city, created_by=actor,
    )
    copy.set_password(password)
    copy.save()
    copy.departments.set(employee.departments.all())
    copy.languages.set(employee.languages.all())
    log_employee(copy, actor, f"Duplicated from employee {employee.pk}")
    return copy


@transaction.atomic
def duplicate_department(department):
    base, n = f"{department.name} (copy)", 1
    name = base
    while Department.objects.filter(name=name).exists():
        n += 1
        name = f"{base} {n}"
    copy = Department.objects.create(
        name=name, type=department.type, access_type=department.access_type, filters=department.filters
    )
    DepartmentPermission.objects.bulk_create(
        DepartmentPermission(department=copy, feature_id=p.feature_id, level=p.level)
        for p in department.permissions.all()
    )
    return copy


def set_permission(department, feature, level):
    if level not in DepartmentPermission.Level.values:
        raise ValidationError({"level": "Use 0 (none), 1 (read) or 2 (write)."})
    DepartmentPermission.objects.update_or_create(department=department, feature=feature, defaults={"level": level})
