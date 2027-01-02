import hashlib
import secrets
from datetime import timedelta

from django.utils import timezone
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import SAFE_METHODS, BasePermission
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import Token

from .models import PortalSession

SESSION_LIFETIME = timedelta(hours=12)


class PortalToken(Token):
    """Its own token type: the employee API refuses it, and this API refuses employee tokens."""

    token_type = "portal"
    lifetime = timedelta(minutes=15)


class PortalUser:
    """request.user of the portal. It is not an employee and has no CRM permissions."""

    is_authenticated = True
    is_active = True
    is_anonymous = is_staff = is_superuser = False

    def __init__(self, session):
        self.session, self.client, self.employee, self.pk = session, session.client, session.employee, session.client_id


def _hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


def _tokens(session, refresh):
    access = PortalToken()
    access["sid"] = session.pk
    return {"access": str(access), "refresh": refresh}


def start_session(client, ip, employee=None, can_write=True):
    PortalSession.objects.filter(client=client, expires_at__lt=timezone.now()).delete()
    refresh = secrets.token_urlsafe(48)
    session = PortalSession.objects.create(
        client=client, employee=employee, can_write=can_write, ip=ip, refresh_hash=_hash(refresh), expires_at=timezone.now() + SESSION_LIFETIME)
    return _tokens(session, refresh)


def _usable(session):
    client, employee = session.client, session.employee
    if session.revoked or session.expires_at < timezone.now() or client.deleted:
        return False
    if employee:
        return employee.is_active and not employee.is_deleted
    return client.portal_access and not client.disabled


def refresh_session(refresh):
    session = PortalSession.objects.select_related("client", "employee").filter(refresh_hash=_hash(str(refresh or ""))).first()
    if session is None or not _usable(session):
        raise AuthenticationFailed("Your session has ended. Sign in again.")
    new = secrets.token_urlsafe(48)
    # Compare-and-swap: a refresh token works once, even with two requests at the same moment
    values = {"refresh_hash": _hash(new)}
    if not session.employee_id:
        values["expires_at"] = timezone.now() + SESSION_LIFETIME
    if not PortalSession.objects.filter(pk=session.pk, refresh_hash=session.refresh_hash, revoked=False).update(**values):
        raise AuthenticationFailed("Your session has ended. Sign in again.")
    return _tokens(session, new)


def end_sessions(client, keep=None):
    PortalSession.objects.filter(client=client).exclude(pk=keep).update(revoked=True)


class PortalAuthentication(BaseAuthentication):
    def authenticate(self, request):
        parts = get_authorization_header(request).decode("latin-1").split()
        if len(parts) != 2 or parts[0].lower() != "bearer":
            return None
        try:
            token = PortalToken(parts[1])
        except TokenError:
            raise AuthenticationFailed("Your session has ended. Sign in again.")
        session = PortalSession.objects.select_related("client", "employee").filter(pk=token.get("sid")).first()
        if session is None or not _usable(session):
            raise AuthenticationFailed("Your session has ended. Sign in again.")
        return PortalUser(session), token

    def authenticate_header(self, request):
        return "Bearer"


class IsPortalClient(BasePermission):
    message = "This is a read-only view of the client portal."

    def has_permission(self, request, view):
        if not isinstance(request.user, PortalUser):
            return False
        return request.method in SAFE_METHODS or request.user.session.can_write
