import io
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.core import signing
from django.core.mail import EmailMessage
from django.core.validators import validate_email
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.crypto import get_random_string
from openpyxl import Workbook, load_workbook
from rest_framework.exceptions import ValidationError

from accounts.models import Department

from .models import ActivityLog, Application, Client, Communication, Document, LeadList, Reminder, Tag, TagLog

CONDITIONS = {"=": "iexact", "contains": "icontains", "starts": "istartswith", "ends": "iendswith"}


def log(client, user, note, task=None):
    return ActivityLog.objects.create(client=client, created_by=user, note=note, task=task)


# ---- Who can see which client ----------------------------------------------------------------
def visible_clients(user, queryset=None):
    """Applies the Client Access rule of each of the employee's departments (union of all)."""
    queryset = Client.objects.all() if queryset is None else queryset
    if user.is_superuser:
        return queryset
    allowed = Q(manager=user)
    for department in user.departments.filter(disabled=False, deleted=False):
        if department.access_type == Department.Access.ALL:
            return queryset
        if department.access_type == Department.Access.ASSIGNED:
            if user.role == user.Role.MANAGER:
                allowed |= Q(manager__departments=department)
        else:
            allowed |= department_filter(department.filters)
    return queryset.filter(pk__in=Client.objects.filter(allowed).values("pk"))


FILTER_LOOKUPS = {
    "regions": "country__region__in", "countries": "country_id__in", "cities": "city_id__in",
    "languages": "language_id__in", "client_types": "client_type__in", "client_states": "state__in",
    "lead_statuses": "lead_status__in", "client_statuses": "client_status__in", "trader_statuses": "client_status__in",
    "whitelabel_statuses": "whitelabel__status__in", "platforms": "accounts__platform_id__in",
    "departments": "manager__departments__in",
}


def department_filter(filters):
    """Empty list = All. An entirely empty filter therefore means every client."""
    query = Q()
    for key, lookup in FILTER_LOOKUPS.items():
        values = filters.get(key) or []
        if values:
            query &= Q(**{lookup: values})
    if not query:
        return Q(pk__isnull=False)
    return query


# ---- Search ----------------------------------------------------------------------------------
TEXT_FILTERS = {
    "crm_ids": ["id"], "emails": ["email", "second_email"], "phones": ["phone", "second_phone"],
    "accounts": ["accounts__login"], "countries_text": ["country__name"], "tags_text": ["tags__name"],
}
BOOLEANS = {
    "has_logged_in": Q(first_login__isnull=False), "is_verified": Q(verified=True), "verified_manually": Q(verification_method="Manual Verification"),
    "is_funded": Q(first_deposit_at__isnull=False), "is_trader": Q(is_trader=True), "is_ib": Q(is_ib=True), "has_referrals": Q(referrals__isnull=False),
    "is_referral": Q(ib_parent__isnull=False), "is_pamm_trader": Q(is_pamm_trader=True), "has_pamm_accounts": Q(accounts__is_pamm_trader=True),
    "has_pamm_investors": Q(accounts__platform__is_pamm=True),
}


def _split(value):
    return [v.strip() for v in str(value).replace("\n", ",").split(",") if v.strip()]


def _matching(condition):
    """Clients matching a condition, as a sub-query, so that joins cannot interfere with each other."""
    return Q(pk__in=Client.objects.filter(condition).values("pk"))


def _combine(queries, match):
    combined = queries[0]
    for query in queries[1:]:
        combined = combined | query if match == "any" else combined & query
    return combined


def _apply(queryset, queries, mode):
    """mode: include (default), exclude, or off ("Don't apply any filter"). The items of a section are joined with AND."""
    if not queries or mode == "off":
        return queryset
    combined = _combine(queries, "all")
    return queryset.exclude(combined) if mode == "exclude" else queryset.filter(combined)


def filter_clients(queryset, params):
    if params.get("deleted", "exclude") == "exclude":
        queryset = queryset.filter(deleted=False)

    # General filters: a client matching any one of them is kept
    general = []
    for key, columns in TEXT_FILTERS.items():
        words = _split(params.get(key, ""))
        if words:
            lookup = CONDITIONS.get(params.get(f"{key}_condition", "contains").lower(), "icontains")
            query = Q()
            for word in words:
                for column in columns:
                    query |= Q(**{f"{column}__{lookup}": word})
            general.append(_matching(query))
    names = _split(params.get("names", ""))
    if names:
        lookup = CONDITIONS.get(params.get("names_condition", "contains").lower(), "icontains")
        query = Q()
        for name in names:
            query |= Q(**{f"full_name__{lookup}": " ".join(name.split())})
        general.append(Q(pk__in=with_full_name(Client.objects.all()).filter(query).values("pk")))
    if general:
        queryset = queryset.filter(_combine(general, "any"))

    for key, lookup in {
        "state": "state__in", "manager": "manager_id__in", "countries": "country_id__in", "cities": "city_id__in", "tags": "tags__in",
        "departments": "manager__departments__in", "department_types": "manager__departments__type__in",
    }.items():
        values = _split(params.get(key, ""))
        if values:
            queryset = queryset.filter(**{lookup: values})

    statuses = []
    for key in ("lead_status", "client_status", "sales_status"):
        values = _split(params.get(key, ""))
        if values:
            statuses.append(Q(**{f"{key}__in": values}))
    queryset = _apply(queryset, statuses, params.get("status_mode"))

    groups = []
    history = _split(params.get("lead_history", ""))
    if history:
        queries = [_matching(Q(reminders__outcome_status_id=value)) for value in history]
        groups.append(_combine(queries, params.get("lead_history_match")))
    chosen = [name for name in _split(params.get("client_booleans", "")) if name in BOOLEANS]
    if chosen:
        groups.append(_combine([_matching(BOOLEANS[name]) for name in chosen], params.get("client_booleans_match")))
    platforms = _split(params.get("platforms", ""))
    if platforms:
        queries = [_matching(Q(accounts__platform_id=value)) for value in platforms]
        groups.append(_combine(queries, params.get("platforms_match")))
    return _apply(queryset, groups, params.get("booleans_mode")).distinct()


def with_full_name(queryset):
    from django.db.models import CharField, Value
    from django.db.models.functions import Concat, Replace

    joined = Concat("first_name", Value(" "), "middle_name", Value(" "), "last_name", output_field=CharField())
    return queryset.annotate(full_name=Replace(joined, Value("  "), Value(" ")))


def global_search(queryset, field, condition, text):
    """The search box in the top bar."""
    if len(text) < 4 and field not in ("id", "login"):
        raise ValidationError("Minimum of 4 Characters is required!")
    lookup = CONDITIONS.get(condition.lower(), "icontains")
    columns = {
        "id": ["id"], "name": ["full_name"], "email": ["email"], "country": ["country__name"], "login": ["accounts__login"],
        "phone": ["phone", "second_phone"], "tags": ["tags__name"],
    }
    chosen = columns.get(field) or [c for group in columns.values() for c in group]
    query = Q()
    for column in chosen:
        query |= Q(**{f"{column}__{lookup}": text})
    return with_full_name(queryset.filter(deleted=False)).filter(query).distinct()[:25]


# ---- Client life cycle -----------------------------------------------------------------------
@transaction.atomic
def create_client(data, user, note="Created", **extra):
    from trading.models import Platform
    from trading.services import open_account

    tags, wallet = data.pop("tags", []), data.pop("open_platform", None)
    client = Client.objects.create(**data, created_by=user, assigned_on=timezone.now() if data.get("manager") else None, **extra)
    client.tags.set(tags)
    log(client, user, note)
    if client.manager:
        log(client, user, f"Assigned to manager ({client.manager.name})")
        Reminder.objects.create(
            client=client, remind_to=client.manager, created_by=user, remind_at=timezone.now(), note="New client created"
        )
    if wallet:
        platform = Platform.objects.get(pk=wallet)
        account_type = platform.account_types.filter(enabled=True, is_demo=False).first()
        if account_type:
            open_account(client, account_type, user)
    return client


TRACKED = {
    "manager": "Assigned to manager", "is_test_profile": "Test Profile", "country": "Country", "city": "City",
    "email": "Email", "phone": "Phone", "client_status": "Client Status", "lead_status": "Lead Status", "kyc_rule": "KYC Rule",
}


def _show(value):
    if isinstance(value, bool):
        return "YES" if value else "NO"
    return "N/A" if value in (None, "") else str(value)


@transaction.atomic
def update_client(client, data, user):
    data = dict(data)
    tags = data.pop("tags", None)
    notes = []
    for field, value in data.items():
        old = getattr(client, field)
        if old == value:
            continue
        setattr(client, field, value)
        label = TRACKED.get(field, field.replace("_", " ").capitalize())
        notes.append(f"{label} changed from '{_show(old)}' to '{_show(value)}'")
        if field == "manager":
            client.assigned_on = timezone.now()
        if field == "sales_status":
            client.sales_status_set_by, client.sales_status_set_on = user, timezone.now()
    if {"is_trader", "is_pamm_trader"} & set(data):
        refresh_state(client)
    client.save()
    if tags is not None:
        client.tags.set(tags)
        notes.append("Tags updated")
    for note in notes:
        log(client, user, note)
    return client


def refresh_state(client):
    """State badge shown on the client card."""
    if client.state == Client.State.LEAD:
        return
    client.state = (
        Client.State.IB_TRADER if client.is_ib and client.is_trader
        else Client.State.IB if client.is_ib
        else Client.State.PAMM if client.is_pamm_trader
        else Client.State.TRADER if client.is_trader
        else Client.State.CLIENT
    )


@transaction.atomic
def convert_lead(client, user):
    if client.state != Client.State.LEAD:
        raise ValidationError("This profile is already a client.")
    client.state, client.converted_on, client.client_status = Client.State.CLIENT, timezone.now(), Client.ClientStatus.IN_KYC
    refresh_state(client)
    client.save()
    log(client, user, "Client Status Changed From (Lead) to (inKYC).")


@transaction.atomic
def set_deleted(client, user, deleted):
    client.deleted = deleted
    client.save(update_fields=["deleted"])
    log(client, user, "Client deleted" if deleted else "Client restored")


def remove_from_crm(client):
    """Permanent removal. Refused once money or trading accounts exist, so the ledger stays intact."""
    if not client.deleted:
        raise ValidationError("Delete the client first.")
    if client.transactions.exists() or client.accounts.exists():
        raise ValidationError("This client has accounts or transactions and cannot be removed.")
    client.delete()


@transaction.atomic
def set_disabled(client, user, disabled):
    client.disabled = disabled
    client.save(update_fields=["disabled"])
    log(client, user, "Client disabled" if disabled else "Client enabled")


@transaction.atomic
def force_verify(client, user, verified):
    client.verified, client.verified_by = verified, user if verified else None
    client.verified_on = timezone.now() if verified else None
    client.verification_method = "Manual Verification" if verified else ""
    if verified and client.client_status in (Client.ClientStatus.NEW, Client.ClientStatus.IN_KYC):
        client.client_status = Client.ClientStatus.VERIFIED
    client.save()
    log(client, user, "Manually Force Verification" if verified else "Disable Manually Force Verification")


def kyc_progress(client):
    """Requirement -> state for the 'account is verified' card."""
    today = timezone.localdate()
    steps = []
    for requirement in client.kyc_rule.requirements if client.kyc_rule else ["ID", "Proof of Address", "Questionnaire"]:
        if requirement == "Questionnaire":
            application = Application.objects.filter(client=client).first()
            done = application and application.status == Application.Status.APPROVED
            steps.append({"name": requirement, "status": "APPROVED" if done else "INCOMPLETE", "ok": bool(done)})
            continue
        names = ["ID", "Passport", "Driving Licence"] if requirement == "ID" else [requirement]
        documents = client.documents.filter(type__name__in=names)
        approved = documents.filter(status=Document.Status.APPROVED).order_by("-created_at").first()
        if approved and approved.expiry_date and approved.expiry_date < today:
            state = f"EXPIRED ({approved.expiry_date:%d-%m-%Y})"
        elif approved:
            state = "APPROVED"
        else:
            state = "PENDING" if documents.filter(status=Document.Status.PENDING).exists() else "NOT STARTED"
        steps.append({"name": requirement, "status": state, "ok": state == "APPROVED"})
    return steps


def auto_verify(client, user=None):
    if client.verified or not all(step["ok"] for step in kyc_progress(client)):
        return False
    client.verified, client.verified_on, client.verification_method = True, timezone.now(), "Auto Verification"
    if client.client_status in (Client.ClientStatus.NEW, Client.ClientStatus.IN_KYC):
        client.client_status = Client.ClientStatus.VERIFIED
    client.save()
    log(client, user, "Client Profile is verified automatically.")
    return True


# ---- Portal and email ------------------------------------------------------------------------
def set_portal_password(client, user, password=None):
    generated = password is None
    password = password or get_random_string(14)
    if len(password) < 8:
        raise ValidationError({"password": "Use at least 8 characters."})
    client.portal_password, client.portal_access = make_password(password), True
    client.save(update_fields=["portal_password", "portal_access"])
    client.portal_sessions.update(revoked=True)  # signs the client out everywhere
    send_email(client, user, "Your portal password", f"Hello {client.first_name},\n\nYour new password is: {password}\n")
    log(client, user, "Portal password reset" if generated else "Portal password changed")


def portal_link(client, user, write):
    """Short-lived signed link. The client portal must verify it with the same SECRET_KEY."""
    if not settings.CLIENT_PORTAL_URL:
        raise ValidationError("CLIENT_PORTAL_URL is not configured.")
    token = signing.dumps({"client": client.pk, "employee": user.pk, "write": write}, salt="portal-view")
    log(client, user, "Opened the client portal")
    return f"{settings.CLIENT_PORTAL_URL}/crm-view?token={token}"


def send_email(client, user, subject, body, email_type=None, cc="", bcc="", attachment=None):
    lists = {"cc": _split(cc), "bcc": _split(bcc)}
    for field, addresses in lists.items():
        for address in addresses:
            try:
                validate_email(address)
            except Exception:
                raise ValidationError({field: f"{address} is not a valid email."})
    hide = subject == "Your portal password" or "password is:" in body
    row = Communication.objects.create(
        client=client, email_type=email_type, subject=subject, body="[password email, content not stored]" if hide else body,
        cc=cc, bcc=bcc, from_email=settings.DEFAULT_FROM_EMAIL, initiated_by=user, attachment=attachment or "",
    )
    return _deliver(row, body)


def _deliver(row, body=None):
    from company.services import get_setting

    if get_setting("edit_email_config") == "Disabled":  # Config > Email Templates > Email Config
        return row
    message = EmailMessage(
        row.subject, body or row.body, settings.DEFAULT_FROM_EMAIL, [row.client.email], bcc=_split(row.bcc), cc=_split(row.cc)
    )
    if row.attachment:
        with row.attachment.open("rb") as handle:
            message.attach(row.attachment.name.split("/")[-1], handle.read())
    try:
        row.sent = bool(message.send())
    except OSError:
        row.sent = False
    row.sent_number += 1 if row.sent else 0
    row.save(update_fields=["sent", "sent_number"])
    return row


def resend(row, user):
    if row.body.startswith("[password email"):
        raise ValidationError("Password emails cannot be resent. Reset the password instead.")
    log(row.client, user, f"Email resent: {row.subject}")
    return _deliver(row)


def render_template(text, client):
    values = {"first_name": client.first_name, "last_name": client.last_name, "full_name": client.name, "email": client.email}
    for key, value in values.items():
        text = text.replace("{" + key + "}", value)
    return text


def send_welcome(client, user):
    from company.models import EmailType

    template = EmailType.objects.filter(name="Welcome Email", enabled=True).first()
    subject = template.subject if template and template.subject else "Welcome"
    body = template.body if template and template.body else "Hello {first_name},\n\nWelcome."
    row = send_email(client, user, render_template(subject, client), render_template(body, client), template)
    log(client, user, f"Welcome email sent to Client {client.pk}")
    return row


# ---- Reminders -------------------------------------------------------------------------------
def reminders_overview(queryset):
    now, pending = timezone.now(), queryset.filter(status=Reminder.Status.PENDING)
    return {
        "total_pending": pending.count(),
        "today": pending.filter(remind_at__date=now.date()).count(),
        "next_7_days": pending.filter(remind_at__gt=now, remind_at__lte=now + timedelta(days=7)).count(),
        "next_30_days": pending.filter(remind_at__gt=now, remind_at__lte=now + timedelta(days=30)).count(),
    }


@transaction.atomic
def complete_reminder(reminder, user, data):
    if reminder.status != Reminder.Status.PENDING:
        raise ValidationError("Only pending reminders can be completed.")
    reminder.status, reminder.outcome_at = Reminder.Status.COMPLETED, timezone.now()
    reminder.outcome = data.get("outcome", "")
    reminder.outcome_type_id, reminder.outcome_status_id = data.get("outcome_type") or None, data.get("outcome_status") or None
    reminder.save()
    if data.get("comment"):
        reminder.client.comments.create(created_by=user, text=data["comment"])
    if data.get("next_remind_at"):
        from django.utils.dateparse import parse_datetime

        when = parse_datetime(str(data["next_remind_at"]))
        if when is None:
            raise ValidationError({"next_remind_at": "Enter a valid date and time."})
        when = timezone.make_aware(when) if timezone.is_naive(when) else when
        Reminder.objects.create(
            client=reminder.client, remind_to=reminder.remind_to, created_by=user, remind_at=when,
            time_zone=data.get("next_time_zone") or reminder.time_zone, note=data.get("next_note", ""),
        )
    log(reminder.client, user, f"Reminder #{reminder.pk} completed")


def bulk_reminders(queryset, user, action, value):
    count = queryset.filter(status=Reminder.Status.PENDING).count()
    pending = queryset.filter(status=Reminder.Status.PENDING)
    if action == "reschedule":
        pending.update(remind_at=value)
    elif action == "reassign":
        pending.update(remind_to=value)
    elif action == "delete":
        pending.update(status=Reminder.Status.DELETED)
    else:
        raise ValidationError({"action": "Unknown action."})
    return count


# ---- Tags ------------------------------------------------------------------------------------
@transaction.atomic
def bulk_tag(clients, tag_names, user, add=True):
    tags = list(Tag.objects.filter(name__in=tag_names, deleted=False))
    for client in clients:
        (client.tags.add if add else client.tags.remove)(*tags)
        log(client, user, f"Tags {'added' if add else 'removed'}: {', '.join(t.name for t in tags)}")
    TagLog.objects.create(created_by=user, note=f"{'Added' if add else 'Removed'} {len(tags)} tag(s) on {len(clients)} client(s)"[:255])
    return len(clients)


# ---- Import ----------------------------------------------------------------------------------
IMPORT_COLUMNS = [
    "First name", "Middle name", "Last name", "Email", "Second Email", "Phone", "Second Phone", "Country", "City", "Company",
    "Source", "Tag", "Language",
]


def import_template():
    book = Workbook()
    book.active.append(IMPORT_COLUMNS)
    buffer = io.BytesIO()
    book.save(buffer)
    return buffer.getvalue()


@transaction.atomic
def import_clients(file, list_name, user, manager=None):
    from company.models import City, Country, Language

    if file.size > 5 * 1024 * 1024:
        raise ValidationError({"file": "Max 5 MB."})
    try:
        sheet = load_workbook(file, read_only=True, data_only=True).active
    except Exception:
        raise ValidationError({"file": "This is not a readable .xlsx file."})
    rows = sheet.iter_rows(values_only=True)
    header = [str(h or "").strip().lower() for h in next(rows, [])]
    if not {"first name", "last name", "email"} <= set(header):
        raise ValidationError({"file": "Use the Excel template: First name, Last name and Email are required."})
    lead_list = LeadList.objects.create(name=list_name or file.name, created_by=user)
    created, rejected, seen = 0, [], set()
    for number, values in enumerate(rows, start=2):
        row = {h: str(v).strip() for h, v in zip(header, values) if v not in (None, "")}
        if not row:
            continue
        email = row.get("email", "").lower()
        try:
            validate_email(email)
            if not row.get("first name") or not row.get("last name"):
                raise ValueError("First and last name are required")
            if email in seen or Client.objects.filter(email__iexact=email).exists():
                raise ValueError("Email already exists")
            country = Country.objects.filter(name__iexact=row["country"]).first() if "country" in row else None
            if "country" in row and country is None:
                raise ValueError(f"Unknown country: {row['country']}")
        except Exception as exc:
            reason = exc.messages[0] if hasattr(exc, "messages") else str(exc)
            rejected.append({"row": number, "email": email, "reason": reason})
            continue
        seen.add(email)
        tag = [Tag.objects.get_or_create(name=row["tag"], defaults={"owner": user})[0]] if "tag" in row else []
        create_client(
            {
                "first_name": row["first name"], "middle_name": row.get("middle name", ""), "last_name": row["last name"],
                "email": email, "second_email": row.get("second email", ""), "phone": row.get("phone", ""),
                "second_phone": row.get("second phone", ""), "country": country,
                "city": City.objects.filter(name__iexact=row["city"], country=country).first() if "city" in row else None,
                "company_info": row.get("company", ""), "source": row.get("source", ""), "manager": manager, "tags": tag,
                "language": Language.objects.filter(full_name__iexact=row["language"]).first() if "language" in row else None,
            },
            user, note="Imported", creation_method="Import", lead_list=lead_list, state=Client.State.LEAD,
        )
        created += 1
    return {"list": lead_list.pk, "created": created, "rejected": rejected}
