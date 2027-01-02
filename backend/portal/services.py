import re
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.core import signing
from django.core.mail import send_mail
from django.db import IntegrityError, transaction
from django.db.models import F
from django.utils import timezone
from rest_framework.exceptions import AuthenticationFailed, Throttled, ValidationError

from accounts.models import LoginHistory, User
from accounts.services import client_ip
from clients.models import Client
from clients.services import create_client, log, send_email, send_welcome, update_client
from company.models import Country, DocumentType, KYCRule, Language, Setting
from company.services import get_setting, ip_is_blacklisted
from funding.models import ClientPaymentMethod, Transaction, TransactionType
from funding.services import cancel, create_transaction
from ibs.models import IBLink, LinkRegistration, SalesLink
from tasks.models import Task
from tasks.services import create_task
from trading.models import AccountType, Platform, TradingAccount
from trading.services import change_leverage, find_rule, open_account

from . import security
from .authentication import end_sessions, start_session
from .models import EmailCode

ZERO = Decimal("0")
PORTAL = "Portal"
MAX_ACCOUNTS = 20  # per client, for accounts that open without staff
RESET_MAX_AGE = 3600
CRM_VIEW_MAX_AGE = 60
# Payment providers are not connected yet, so only methods that staff settle by hand are offered
MANUAL_METHODS = ("wire transfer", "crypto funding", "crypto withdrawal")


# ---- Passwords -------------------------------------------------------------------------------
def password_rules():
    return {key: int(get_setting(f"portal_password_requirements_{key}")) for key in ("length", "small", "capital", "special", "numbers")}


def check_rules(password, field="password"):
    rules = password_rules()
    counts = {
        "length": len(password), "small": len(re.findall(r"[a-z]", password)), "capital": len(re.findall(r"[A-Z]", password)),
        "special": len(re.findall(r"[@#$%_]", password)), "numbers": len(re.findall(r"[0-9]", password)),
    }
    if len(password) > 128 or any(counts[key] < minimum for key, minimum in rules.items()):
        raise ValidationError({field: "The password does not meet the requirements."})


def brand():
    """Colour and theme of the CRM's Branding page, once somebody saved them there."""
    saved = dict(Setting.objects.filter(key__in=["br_brand_cta_color", "br_brand_default_theme"]).values_list("key", "value"))
    color = str(saved.get("br_brand_cta_color") or "")
    return {"accent": color if re.fullmatch(r"#[0-9a-fA-F]{6}", color) else "", "theme": "light" if str(saved.get("br_brand_default_theme") or "").lower() == "light" else "dark"}


# ---- Sign in ---------------------------------------------------------------------------------
def _record(request, action, name, success, client=None, details=""):
    LoginHistory.objects.create(
        side="client", action=action, name=str(name)[:200], success=success, subject_id=client.pk if client else None, ip=client_ip(request), details=details)


def _limit(request, action, maximum, seconds, name=None, **filters):
    """Counts attempts by address and, for sign-ins, by email as well."""
    since = timezone.now() - timedelta(seconds=seconds)
    rows = LoginHistory.objects.filter(side="client", action=action, time__gte=since, **filters)
    by_ip = rows.filter(ip=client_ip(request)).count()
    by_name = rows.filter(name=name[:200]).count() if name else 0
    if max(by_ip, by_name) >= maximum:
        raise Throttled(detail="Too many attempts. Try again later.")


def _check_ip(request):
    if ip_is_blacklisted(client_ip(request), "portal"):
        raise AuthenticationFailed("This IP address is blocked.")


def login(request, email, password, code="", captcha=""):
    _check_ip(request)
    email, ip = email.strip().lower(), client_ip(request)
    _limit(request, "Login", int(get_setting("max_attempts")), int(get_setting("timeframe")), name=email, success=False)
    if security.login_needs_captcha(ip):
        security.check_captcha(captcha, ip)
    client = Client.objects.filter(email__iexact=email, deleted=False).first()
    if client is None or not client.portal_password:
        make_password(password)  # same response time whether or not the email exists
        valid = False
    else:
        valid = check_password(password, client.portal_password)
    if not valid or not client.portal_access:
        _record(request, "Login", email, False, details="Wrong email or password.")
        raise AuthenticationFailed({"detail": "Wrong email or password.", "needs_captcha": security.login_needs_captcha(ip)})
    if client.disabled:
        _record(request, "Login", email, False, client, "Disabled")
        raise AuthenticationFailed("Your profile is disabled. Contact us.")
    factor = security.two_factor_on(client)
    if factor and not code:
        raise AuthenticationFailed({"detail": "Authentication code required.", "needs_code": True})
    if factor and not security.use_code(factor, code):
        _record(request, "Login", email, False, client, "Wrong authentication code.")
        raise AuthenticationFailed({"detail": "The code is not valid.", "needs_code": True, "needs_captcha": security.login_needs_captcha(ip)})
    now = timezone.now()
    Client.objects.filter(pk=client.pk).update(last_login=now, first_login=client.first_login or now)
    _record(request, "Login", client.name, True, client)
    return start_session(client, client_ip(request))


def crm_view(request, token):
    """The "View Client Portal" button of the CRM (clients.services.portal_link)."""
    try:
        data = signing.loads(str(token or ""), salt="portal-view", max_age=CRM_VIEW_MAX_AGE)
    except signing.BadSignature:
        raise AuthenticationFailed("This link has expired. Open the portal from the CRM again.")
    client = Client.objects.filter(pk=data["client"], deleted=False).first()
    employee = User.objects.filter(pk=data["employee"], is_active=True, is_deleted=False).first()
    if client is None or employee is None:
        raise AuthenticationFailed("This link is not valid.")
    return start_session(client, client_ip(request), employee=employee, can_write=bool(data.get("write")))


# ---- Registration ----------------------------------------------------------------------------
def find_link(ib="", sales=""):
    if ib:
        return IBLink.objects.filter(code=ib, active=True, client__deleted=False, client__is_ib=True).select_related("client").first()
    if sales:
        return SalesLink.objects.filter(code=sales, active=True, owner__is_active=True).select_related("owner").first()
    return None


def count_click(link):
    type(link).objects.filter(pk=link.pk).update(clicks=F("clicks") + 1)


def kyc_rule_for(country, link=None):
    if link and link.kyc_rule_id and link.kyc_rule.enabled and not link.kyc_rule.deleted:
        return link.kyc_rule
    rules = KYCRule.objects.filter(enabled=True, deleted=False, is_special_link=False)
    return (rules.filter(countries=country).first() if country else None) or rules.filter(is_default=True).first()


def registration_form():
    return [f for f in get_setting("registration_form") if f.get("enabled")]


def _check_open():
    if not settings.PORTAL_REGISTRATION_OPEN:
        raise ValidationError("Registration is closed. Contact us to open an account.")


def send_code(request, email, captcha=""):
    """First step of the registration when "Verification Before Registration" is active."""
    _check_ip(request)
    _check_open()
    if not security.email_code_on():
        raise ValidationError("No code is needed.")
    _limit(request, "Email code", 10, 3600)
    if security.captcha_on("registration"):
        security.check_captcha(captcha, client_ip(request))
    email = email.strip().lower()
    if Client.objects.filter(email__iexact=email).exists():
        raise ValidationError({"email": "This email is already registered."})
    _record(request, "Email code", email, True)
    security.send_email_code(email)


def register(request, data):
    _check_ip(request)
    _check_open()
    _limit(request, "Registration", 5, 3600)
    clean, errors = {"email": data["email"].strip().lower()}, {}
    for field in registration_form():
        name, value = field["name"], data.get(field["name"])
        if name in ("country", "language"):
            model = Country if name == "country" else Language
            value = model.objects.filter(pk=value, enabled=True).first() if str(value or "").isdigit() else None
        else:
            value = str(value or "").strip()
            if len(value) > Client._meta.get_field(name).max_length:
                errors[name] = "This is too long."
        if value:
            clean[name] = value
        elif field.get("required"):
            errors[name] = "This field is required."
    for name in ("first_name", "last_name"):
        if not clean.get(name):
            errors.setdefault(name, "This field is required.")
    if Client.objects.filter(email__iexact=clean["email"]).exists():
        errors["email"] = "This email is already registered."
    if errors:
        raise ValidationError(errors)
    check_rules(data["password"])
    if security.email_code_on():  # the captcha was checked when the code was sent
        security.check_email_code(clean["email"], data.get("code"))
    elif security.captcha_on("registration"):
        security.check_captcha(data.get("captcha"), client_ip(request))
    clean.setdefault("language", Language.objects.filter(code=get_setting("reg_default_language")).first())

    link = find_link(data.get("ib", ""), data.get("sales", ""))
    countries = (link.limits or {}).get("countries") if isinstance(link, SalesLink) else None
    if countries and (not clean.get("country") or clean["country"].pk not in [int(c) for c in countries]):
        raise ValidationError({"country": "Registration with this link is not available in your country."})
    clean["kyc_rule"] = kyc_rule_for(clean.get("country"), link)
    if isinstance(link, IBLink):
        clean.update(ib_parent=link.client, manager=link.client.manager)
    elif isinstance(link, SalesLink):
        clean["manager"] = link.owner
    try:
        with transaction.atomic():
            client = create_client(
                clean, None, note="Registered on the client portal", creation_method=PORTAL, source=link.name if link else "",
                portal_access=True, portal_password=make_password(data["password"]), first_login=timezone.now(), last_login=timezone.now())
            if link:
                LinkRegistration.objects.create(client=client, **{"ib_link" if isinstance(link, IBLink) else "sales_link": link})
            EmailCode.objects.filter(email=clean["email"]).delete()
            transaction.on_commit(lambda: send_welcome(client, None))
    except IntegrityError:
        raise ValidationError({"email": "This email is already registered."})
    _record(request, "Registration", client.name, True, client)
    return start_session(client, client_ip(request))


# ---- Forgotten password ----------------------------------------------------------------------
def request_reset(request, email, captcha=""):
    """Answers the same way for every address, so it cannot be used to find out who is a client."""
    _check_ip(request)
    email = email.strip().lower()
    _limit(request, "Password reset", 5, 3600, name=email)
    if security.captcha_on("reset_password"):
        security.check_captcha(captcha, client_ip(request))
    client = Client.objects.filter(email__iexact=email, deleted=False, disabled=False, portal_access=True).first()
    _record(request, "Password reset", email, client is not None, client)
    if client is None:
        return
    # The current hash is part of the signature: the link stops working as soon as the password changes
    token = signing.dumps({"client": client.pk}, salt=f"portal-reset:{client.portal_password}")
    link = f"{settings.CLIENT_PORTAL_URL}/reset-password?id={client.pk}&token={token}"
    # With this subject clients.services.send_email does not store the body, so employees cannot read the link
    send_email(client, None, "Your portal password", f"Hello {client.first_name},\n\nOpen this link within one hour to choose a new password:\n{link}\n\nIf you did not ask for this, ignore this email.")


def reset_password(request, pk, token, password):
    _check_ip(request)
    client = Client.objects.filter(pk=pk, deleted=False, disabled=False, portal_access=True).first() if str(pk).isdigit() else None
    try:
        if client is None:
            raise signing.BadSignature
        data = signing.loads(str(token or ""), salt=f"portal-reset:{client.portal_password}", max_age=RESET_MAX_AGE)
        if data["client"] != client.pk:
            raise signing.BadSignature
    except signing.BadSignature:
        raise ValidationError("This link has expired or was already used. Ask for a new one.")
    _save_password(client, password)
    log(client, None, "Portal password reset by the client")


def change_password(user, current, new):
    if user.employee:
        raise ValidationError("Only the client can change this password.")
    if not check_password(current, user.client.portal_password):
        raise ValidationError({"current_password": "This is not your current password."})
    _save_password(user.client, new, "new_password", keep=user.session.pk)
    log(user.client, None, "Portal password changed by the client")


@transaction.atomic
def _save_password(client, password, field="password", keep=None):
    check_rules(password, field)
    client.portal_password = make_password(password)
    client.save(update_fields=["portal_password"])
    end_sessions(client, keep)


# ---- Profile ---------------------------------------------------------------------------------
INSTANT_FIELDS = {"language", "time_zone", "telegram_id"}
REQUEST_FIELDS = {"first_name", "middle_name", "last_name", "phone", "second_phone"}


def mark_portal(task):
    task.initiated_on = PORTAL
    task.save(update_fields=["initiated_on"])
    return task


@transaction.atomic
def change_profile(client, actor, field, value):
    """Language, time zone and Telegram change at once. Identity and phone changes need an employee."""
    if field in INSTANT_FIELDS:
        update_client(client, {field: value}, actor)
        return "saved"
    if field not in REQUEST_FIELDS:
        raise ValidationError({field: "This field cannot be changed here."})
    if getattr(client, field) == value:
        raise ValidationError({field: "This is already the current value."})
    if client.tasks.filter(topic=Task.Topic.CHANGE_INFO, status__in=Task.OPEN, payload__field=field).exists():
        raise ValidationError({field: "A change of this field is already waiting for approval."})
    mark_portal(create_task(client, Task.Topic.CHANGE_INFO, actor, title=f"Change {field.replace('_', ' ')}", payload={"field": field, "new": value}))
    return "requested"


# ---- Trading accounts ------------------------------------------------------------------------
def offered_types(client):
    """[(account type, rule or None)] this client may open. A type whose rules all exclude the client is hidden."""
    types = AccountType.objects.filter(enabled=True, show_in_portal=True, platform__enabled=True).select_related("platform").order_by(
        "platform__portal_ordering", "platform_id", "portal_ordering", "id")
    result = []
    for account_type in types:
        platform = account_type.platform
        if platform.kind == Platform.Kind.IB_WALLET and not client.is_ib:
            continue
        if platform.kind == Platform.Kind.WALLET and not client.wallet_enabled:
            continue
        if platform.is_external and settings.TRADING_GATEWAY.endswith("UnconfiguredGateway"):
            continue
        rule = find_rule(client, account_type)
        if rule is None and account_type.rules.filter(enabled=True).exists():
            continue
        result.append((account_type, rule))
    return result


def _leverage(rule, value):
    try:
        leverage = int(value or (rule.default_leverage if rule else 100))
    except (TypeError, ValueError):
        raise ValidationError({"leverage": "Enter a number."})
    offered = [int(x) for x in rule.leverages] if rule and rule.leverages else [rule.default_leverage if rule else 100]
    if leverage not in offered:
        raise ValidationError({"leverage": "This leverage is not offered for this account type."})
    return leverage


@transaction.atomic
def request_account(client, actor, type_id, leverage=None, accepted=False):
    Client.objects.select_for_update().get(pk=client.pk)  # two clicks cannot pass the limits together
    account_type, rule = next(((t, r) for t, r in offered_types(client) if t.pk == type_id), (None, None))
    if account_type is None:
        raise ValidationError({"account_type": "This account type is not available."})
    leverage = _leverage(rule, leverage)
    if rule and rule.disclosure_enabled and not accepted:
        raise ValidationError({"accepted": "Accept the disclosure first."})
    same = client.accounts.filter(account_type=account_type).count()
    wallet = account_type.platform.kind in (Platform.Kind.WALLET, Platform.Kind.IB_WALLET)
    limit = rule.allowed_accounts if rule else (1 if wallet else 0)
    waiting = client.tasks.filter(topic=Task.Topic.NEW_ACCOUNT, status__in=Task.OPEN, payload__account_type=account_type.pk)
    if limit and same + waiting.count() >= limit:
        raise ValidationError("You already have the maximum number of accounts of this type.")
    # Without a rule only wallets open at once; everything else goes to operations
    automatic = (rule.opening_strategy == "Auto Approve" and not rule.is_paid) if rule else wallet
    if automatic and client.accounts.count() < MAX_ACCOUNTS:
        return open_account(client, account_type, actor, leverage=leverage), None
    task = create_task(client, Task.Topic.NEW_ACCOUNT, actor, title=f"New {account_type.name} account", platform=account_type.platform,
                       payload={"account_type": account_type.pk, "leverage": leverage})
    return None, mark_portal(task)


@transaction.atomic
def request_leverage(client, actor, account, value):
    if not account.platform.is_external or not account.enabled:
        raise ValidationError("The leverage of this account cannot be changed.")
    leverage = _leverage(account.rule, value)
    if leverage == account.leverage:
        raise ValidationError({"leverage": "This is already the current leverage."})
    if account.rule and account.rule.leverage_strategy == "Auto Approve":
        change_leverage(account, leverage, actor)
        return "saved"
    if account.tasks.filter(topic=Task.Topic.LEVERAGE, status__in=Task.OPEN).exists():
        raise ValidationError("A leverage change of this account is already waiting for approval.")
    mark_portal(create_task(client, Task.Topic.LEVERAGE, actor, account=account, platform=account.platform, payload={"leverage": leverage}))
    return "requested"


# ---- Money -----------------------------------------------------------------------------------
def method_currency(method):
    """The currency is part of the method's name, as in the old CRM. Empty = any currency."""
    name = method.name.upper()
    if "USDT" in name:
        return "USD"
    match = re.search(r"\b(USD|ZAR|EUR|GBP)\b", name)
    return match.group(1) if match else ""


def manual_methods(direction):
    """direction: Deposit or Withdrawal"""
    rows = DocumentType.objects.filter(form_type="payment", enabled=True, deleted=False, test_mode=False, used_as__in=[direction, "Both"])
    return [m for m in rows.select_related("deposit_instruction") if m.name.lower().startswith(MANUAL_METHODS)]


def own_account(client, pk, field):
    account = client.accounts.select_related("platform", "rule").filter(pk=pk).first() if str(pk or "").isdigit() else None
    if account is None:
        raise ValidationError({field: "Choose the account."})
    return account


def _type(name):
    row = TransactionType.objects.filter(name=name, disabled=False).first()
    if row is None:
        raise ValidationError("This operation is not available right now.")
    return row


def _match_currency(method, account):
    currency = method_currency(method)
    if currency and currency != account.currency:
        raise ValidationError({"method": f"This method is for {currency} accounts only."})


def _submit(client, actor, **fields):
    try:
        row = create_transaction(actor, client=client, **fields)
    except ValidationError as exc:
        if isinstance(exc.detail, dict) and "amount_requested" in exc.detail:  # the portal forms call it "amount"
            raise ValidationError({"amount": exc.detail["amount_requested"]})
        raise
    mark_portal(row.task)
    _notify_operations(row)
    return row


def _notify_operations(row):
    """Config > Payment Methods > "Notify Ops By Email". Skipped when the topic is already announced by create_task."""
    recipients = [x.strip() for x in str(get_setting("ops_issues_email")).split(",") if x.strip()]
    if row.method and row.method.notify_ops_by_email and recipients and row.task.topic not in get_setting("ops_tasks_notifications"):
        text = f"Task #{row.task_id}: {row.task.topic} of {row.amount_requested} {row.currency} by {row.method.name} for client {row.client_id}"
        transaction.on_commit(lambda: send_mail(f"New {row.task.topic} task", text, None, recipients, fail_silently=True))


@transaction.atomic
def deposit(client, actor, data):
    account = own_account(client, data.get("to_account"), "to_account")
    method = next((m for m in manual_methods("Deposit") if str(m.pk) == str(data.get("method"))), None)
    if method is None:
        raise ValidationError({"method": "Choose the payment method."})
    _match_currency(method, account)
    amount, minimum = data["amount"], account.rule.min_deposit if account.rule else ZERO
    if amount < minimum and not account.transactions_in.filter(status="Approved").exists():
        raise ValidationError({"amount": f"The first deposit must be at least {minimum} {account.currency}."})
    tx_id = data.get("tx_id", "")
    missing = {name: "This field is required." for name in ("tx_id", "transfer_copy") if name in method.required_fields and not data.get(name)}
    if missing:
        raise ValidationError(missing)
    if tx_id and Transaction.objects.filter(client=client, tx_id=tx_id).exclude(status__in=["Declined", "Cancelled"]).exists():
        raise ValidationError({"tx_id": "You already sent a request with this reference."})
    return _submit(client, actor, type=_type("Deposit as Payment"), to_account=account, method=method, amount_requested=amount,
                   tx_id=tx_id, transfer_copy=data.get("transfer_copy") or "")


@transaction.atomic
def withdraw(client, actor, data):
    if settings.PORTAL_WITHDRAWAL_REQUIRES_VERIFICATION and not client.verified:
        raise ValidationError("Your profile must be verified before you can withdraw.")
    account = own_account(client, data.get("from_account"), "from_account")
    details = ClientPaymentMethod.objects.select_related("type").filter(
        client=client, status="Approved", pk=data.get("payment_method") if str(data.get("payment_method") or "").isdigit() else 0).first()
    if details is None:
        raise ValidationError({"payment_method": "Choose an approved payment method."})
    _match_currency(details.type, account)
    name = "Withdraw from IB Wallet" if account.platform.kind == Platform.Kind.IB_WALLET else "Withdraw"
    target = details.wallet_address or details.iban or details.account_number
    summary = ", ".join(x for x in (f"Method #{details.pk}", details.holder_name or details.wallet_holder, details.bank_name or details.network_name, target) if x)
    return _submit(client, actor, type=_type(name), from_account=account, method=details.type, amount_requested=data["amount"], payment_details=summary[:255])


def transfer_type(source, target):
    wallet, ib, pamm = Platform.Kind.WALLET, Platform.Kind.IB_WALLET, Platform.Kind.PAMM
    if target.platform.kind == pamm:
        return "PAMM Deposit"
    if source.platform.kind == pamm:
        return "PAMM Withdrawal"
    if source.platform.kind == ib:
        return "Transfer from IB wallet to Account"
    if source.platform.kind == wallet:
        return "Transfer from Wallet to Account"
    if target.platform.kind == wallet:
        return "Transfer from Account to Wallet"
    return "Transfer between Trading Accounts"


@transaction.atomic
def transfer(client, actor, data):
    source, target = own_account(client, data.get("from_account"), "from_account"), own_account(client, data.get("to_account"), "to_account")
    if source.currency != target.currency:
        raise ValidationError({"to_account": "Choose two accounts with the same currency. For a conversion, contact us."})
    return _submit(client, actor, type=_type(transfer_type(source, target)), from_account=source, to_account=target, amount_requested=data["amount"])


def cancel_request(client, actor, pk):
    row = Transaction.objects.filter(client=client, pk=pk, task__initiated_on=PORTAL).first()
    if row is None:
        raise ValidationError("This request cannot be cancelled here.")
    cancel(row, actor)


# ---- Payment details -------------------------------------------------------------------------
METHOD_FIELDS = {
    "wire": ({"holder_name", "bank_name", "swift"}, {"title", "iban", "account_number", "bank_address"}),
    "crypto": ({"wallet_address", "network_name"}, {"title", "wallet_holder"}),
}


BANK_FIELDS = {"iban", "holder_name", "bank_name", "bank_address", "swift", "account_number", "wallet_address", "network_name"}


def method_fields(method):
    """(required, optional): the usual fields of the method plus the CRM's "Required Fields"."""
    required, optional = METHOD_FIELDS[method_kind(method)]
    required = required | (BANK_FIELDS & set(method.required_fields))
    return required, optional - required


def method_kind(method):
    return "crypto" if "crypto" in method.name.lower() else "wire"


@transaction.atomic
def add_payment_method(client, actor, data):
    options = {m.pk: m for direction in ("Withdrawal", "Deposit") for m in manual_methods(direction)}
    method = options.get(int(data["type"])) if str(data.get("type") or "").isdigit() else None
    if method is None:
        raise ValidationError({"type": "Choose the payment method."})
    required, optional = method_fields(method)
    values, errors = {}, {}
    for name in required | optional:
        value = str(data.get(name) or "").strip()
        if len(value) > ClientPaymentMethod._meta.get_field(name).max_length:
            errors[name] = "This is too long."
        elif value:
            values[name] = value
        elif name in required:
            errors[name] = "This field is required."
    if method_kind(method) == "wire" and not (values.get("iban") or values.get("account_number")):
        errors["account_number"] = "Enter the IBAN or the account number."
    if errors:
        raise ValidationError(errors)
    task = mark_portal(create_task(client, Task.Topic.PAYMENT, actor, title="New Payment Method"))
    return ClientPaymentMethod.objects.create(client=client, type=method, task=task, **values)


# ---- Experts (PAMM traders) ------------------------------------------------------------------
def experts():
    """Accounts clients can follow. Platforms > PAMM investor linking = "Off" hides them."""
    return TradingAccount.objects.filter(
        is_pamm_trader=True, enabled=True, is_demo=False, client__isnull=False, client__deleted=False).exclude(
        platform__pamm_investor_linking="Off").select_related("client", "platform")


@transaction.atomic
def follow_expert(client, actor, expert_id, account_id):
    expert = experts().exclude(client=client).filter(pk=expert_id).first() if str(expert_id or "").isdigit() else None
    if expert is None:
        raise ValidationError({"expert": "This expert is not available."})
    account = own_account(client, account_id, "account")
    if not account.platform.is_pamm or account.is_demo or not account.enabled:
        raise ValidationError({"account": "Choose one of your PAMM accounts."})
    if account.currency != expert.currency:
        raise ValidationError({"account": f"This expert trades in {expert.currency}."})
    if account.pamm_links.filter(active=True).exists():
        raise ValidationError({"account": "This account already follows an expert."})
    _no_open_link_task(client, account)
    mark_portal(create_task(client, Task.Topic.PAMM_LINK, actor, account=account, platform=account.platform,
                            payload={"investor_account": account.pk, "trader_account": expert.pk}))


@transaction.atomic
def unfollow_expert(client, actor, account_id):
    account = own_account(client, account_id, "account")
    if not account.pamm_links.filter(active=True).exists():
        raise ValidationError({"account": "This account does not follow an expert."})
    _no_open_link_task(client, account)
    mark_portal(create_task(client, Task.Topic.PAMM_UNLINK, actor, account=account, platform=account.platform, payload={"investor_account": account.pk}))


def _no_open_link_task(client, account):
    if client.tasks.filter(topic__in=[Task.Topic.PAMM_LINK, Task.Topic.PAMM_UNLINK], status__in=Task.OPEN, payload__investor_account=account.pk).exists():
        raise ValidationError({"account": "A request for this account is already waiting for approval."})
