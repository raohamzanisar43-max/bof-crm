import mimetypes

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.http import FileResponse, Http404
from django.utils.dateparse import parse_date
from rest_framework import serializers, status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from clients.models import Application, Document
from clients.services import kyc_progress, log
from company.models import Country, DocumentType, Language
from company.services import get_setting, time_zones
from funding.models import ClientPaymentMethod, Transaction
from funding.services import client_totals
from pamm.models import PammLink
from tasks.models import Task
from tasks.services import create_application_task, create_document_task
from trading.models import Trade
from trading.services import reset_password

from . import questionnaire, security, services
from .authentication import IsPortalClient, PortalAuthentication, refresh_session
from .serializers import (
    AccountSerializer, AmountSerializer, DocumentSerializer, PaymentMethodSerializer, RequestSerializer, TradeSerializer, TransactionSerializer,
)

MAX_ROWS = 1000  # the tables search and page in the browser


class PublicView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get_authenticate_header(self, request):
        return "Bearer"  # failed sign-ins stay 401


class PortalView(APIView):
    """Everything below works on self.me, the signed-in client. No view accepts a client id."""

    authentication_classes = [PortalAuthentication]
    permission_classes = [IsPortalClient]

    @property
    def me(self):
        return self.request.user.client

    @property
    def actor(self):
        """The employee when the portal was opened from the CRM, otherwise None = the client."""
        return self.request.user.employee


def text(data, name):
    return str(data.get(name) or "")


# ---- Public ----------------------------------------------------------------------------------
class ConfigView(PublicView):
    def get(self, request):
        return Response({
            "company_name": get_setting("company_name"),
            "registration_form": services.registration_form(),
            "password_rules": services.password_rules(),
            "countries": list(Country.objects.filter(enabled=True).values("id", "name", "phone_code")),
            "languages": list(Language.objects.filter(enabled=True).values("id", "code", "full_name")),
            "time_zones": time_zones(),
            "registration_open": settings.PORTAL_REGISTRATION_OPEN,
            "contact_email": settings.PORTAL_CONTACT_EMAIL,
            "trading_url": settings.PORTAL_TRADING_URL,
            "session_life_time": get_setting("session_life_time"),
            "brand": services.brand(),
            "email_code": security.email_code_on(),
            "captcha_key": get_setting("recaptcha_public_key") if any(map(security.captcha_on, ("login", "registration", "reset_password"))) else "",
            "captcha": {"login": security.login_needs_captcha(services.client_ip(request)), **{p: security.captcha_on(p) for p in ("registration", "reset_password")}},
        })


class LinkClickView(PublicView):
    def post(self, request):
        link = services.find_link(text(request.data, "ib"), text(request.data, "sales"))
        if link:
            services.count_click(link)
        return Response({"valid": link is not None})


class LoginView(PublicView):
    def post(self, request):
        return Response(services.login(request, text(request.data, "email"), text(request.data, "password"), text(request.data, "code"), text(request.data, "captcha")))


class EmailCodeView(PublicView):
    class Input(serializers.Serializer):
        email = serializers.EmailField(max_length=254)

    def post(self, request):
        data = self.Input(data=request.data)
        data.is_valid(raise_exception=True)
        services.send_code(request, data.validated_data["email"], text(request.data, "captcha"))
        return Response(status=status.HTTP_204_NO_CONTENT)


class RegisterView(PublicView):
    class Input(serializers.Serializer):
        email = serializers.EmailField(max_length=254)
        password = serializers.CharField(max_length=128, trim_whitespace=False)

    def post(self, request):
        data = self.Input(data=request.data)
        data.is_valid(raise_exception=True)
        extra = {k: v for k, v in request.data.items() if k not in ("email", "password")}
        return Response(services.register(request, {**extra, **data.validated_data}), status=201)


class RefreshView(PublicView):
    def post(self, request):
        return Response(refresh_session(request.data.get("refresh")))


class ForgotView(PublicView):
    def post(self, request):
        services.request_reset(request, text(request.data, "email"), text(request.data, "captcha"))
        return Response({"detail": "If this email belongs to a client, a link is on its way."})


class ResetView(PublicView):
    def post(self, request):
        services.reset_password(request, text(request.data, "id"), text(request.data, "token"), text(request.data, "password"))
        return Response(status=status.HTTP_204_NO_CONTENT)


class CrmView(PublicView):
    def post(self, request):
        return Response(services.crm_view(request, request.data.get("token")))


# ---- Session and profile ---------------------------------------------------------------------
class LogoutView(PortalView):
    def get_permissions(self):
        return [AllowAny()]  # a read-only view may sign out too

    def post(self, request):
        session = getattr(request.user, "session", None)
        if session:
            session.revoked = True
            session.save(update_fields=["revoked"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class PasswordView(PortalView):
    def post(self, request):
        services.change_password(request.user, text(request.data, "current_password"), text(request.data, "new_password"))
        return Response(status=status.HTTP_204_NO_CONTENT)


class TwoFactorView(PortalView):
    """{"step": "start" | "enable" | "disable", "code": "123456"}"""

    def post(self, request):
        if self.actor:
            raise ValidationError("Only the client can change this.")
        step, code = request.data.get("step"), text(request.data, "code")
        services._limit(request, "Two-factor setup", 10, 600, name=self.me.email, success=False)
        if step == "start":
            return Response(security.start_two_factor(self.me, get_setting("company_name")))
        if step not in ("enable", "disable"):
            raise ValidationError({"step": "Unknown step."})
        try:
            (security.enable_two_factor if step == "enable" else security.disable_two_factor)(self.me, code)
        except ValidationError:
            services._record(request, "Two-factor setup", self.me.email, False, self.me)
            raise
        log(self.me, None, f"Two-factor login turned {'on' if step == 'enable' else 'off'} by the client")
        return Response({"enabled": step == "enable"})


class MeView(PortalView):
    def get(self, request):
        me, session = self.me, request.user.session
        waiting = me.tasks.filter(topic=Task.Topic.CHANGE_INFO, status__in=Task.OPEN)
        return Response({
            "id": me.pk, "name": me.name, "first_name": me.first_name, "middle_name": me.middle_name, "last_name": me.last_name, "email": me.email,
            "phone": me.phone, "second_phone": me.second_phone, "telegram_id": me.telegram_id, "time_zone": me.time_zone,
            "country": me.country.name if me.country else "", "country_id": me.country_id, "city": me.city.name if me.city else "",
            "language": me.language_id, "language_code": me.language.code if me.language else "en", "verified": me.verified, "two_factor": security.two_factor_on(me) is not None,
            "verification": kyc_progress(me), "waiting": [t.payload.get("field") for t in waiting],
            "opened_by": session.employee.name if session.employee else "", "can_write": session.can_write,
        })

    def patch(self, request):
        """One field per call, like the Edit buttons of the profile page."""
        if len(request.data) != 1:
            raise ValidationError("Change one field at a time.")
        field, value = next(iter(request.data.items()))
        value = str(value or "").strip()
        if field == "language":
            value = Language.objects.filter(pk=value, enabled=True).first() if value.isdigit() else None
            if value is None:
                raise ValidationError({field: "Choose a language."})
        elif field == "time_zone":
            if value not in time_zones():
                raise ValidationError({field: "Choose a time zone."})
        elif field in ("first_name", "last_name") and not value:
            raise ValidationError({field: "This field is required."})
        elif field in services.REQUEST_FIELDS | {"telegram_id"} and len(value) > type(self.me)._meta.get_field(field).max_length:
            raise ValidationError({field: "This is too long."})
        return Response({"result": services.change_profile(self.me, self.actor, field, value)})


def visible_requests(client):
    return client.tasks.exclude(type__in=["Internal Private", "External Private"]).select_related(
        "transaction__method", "document", "payment_method__type")


class DashboardView(PortalView):
    def get(self, request):
        me = self.me
        context = {"client": me}
        accounts = me.accounts.select_related("platform", "account_type", "rule")
        rows = transactions_of(me)[:5]
        return Response({
            "totals": client_totals(me), "verified": me.verified, "verification": kyc_progress(me), "accounts_count": accounts.count(),
            "active_count": accounts.filter(enabled=True).count(),
            "accounts": AccountSerializer(accounts[:5], many=True).data,
            "transactions": TransactionSerializer(rows, many=True, context=context).data,
            "requests": RequestSerializer(visible_requests(me)[:5], many=True).data,
        })


class NotificationsView(PortalView):
    def get(self, request):
        tasks = visible_requests(self.me).filter(silent=False, status__in=["Approved - Closed", "Not Approved - Closed"], processed_at__isnull=False)
        return Response(RequestSerializer(tasks.order_by("-processed_at")[:20], many=True).data)


# ---- Accounts --------------------------------------------------------------------------------
class AccountTypesView(PortalView):
    def get(self, request):
        platforms = {}
        for kind, rule in services.offered_types(self.me):
            row = {"id": kind.pk, "name": kind.name, "currency": kind.currency, "is_demo": kind.is_demo, "min_deposit": str(rule.min_deposit) if rule else "0.00",
                   "leverages": [], "default_leverage": None, "disclosure": None}
            if kind.platform.is_external:
                row["default_leverage"] = rule.default_leverage if rule else 100
                row["leverages"] = [int(x) for x in rule.leverages] if rule and rule.leverages else [row["default_leverage"]]
            if rule:
                row.update(commission=rule.commission, spread=rule.spread, contract_size=rule.contract_size, description=rule.description)
                if rule.disclosure_enabled:
                    row["disclosure"] = {"text": rule.disclosure_text, "link": rule.disclosure_link}
            for key in ("min_deposit", "commission", "spread", "contract_size"):
                if get_setting(f"hide_{key}_portal"):
                    row.pop(key, None)
            row["hide_leverage"] = bool(get_setting("hide_leverage_portal"))  # the default leverage is used then
            platforms.setdefault(kind.platform_id, {"id": kind.platform_id, "name": kind.platform.name, "types": []})["types"].append(row)
        return Response(list(platforms.values()))


class AccountsView(PortalView):
    def get(self, request):
        rows = self.me.accounts.select_related("platform", "account_type", "rule")
        return Response(AccountSerializer(rows, many=True).data)

    def post(self, request):
        kind = text(request.data, "account_type")
        account, task = services.request_account(
            self.me, self.actor, int(kind) if kind.isdigit() else 0, request.data.get("leverage"), request.data.get("accepted") is True)
        return Response({"result": "opened" if account else "requested", "login": account.login if account else ""}, status=201)


class LeverageView(PortalView):
    def post(self, request, pk):
        return Response({"result": services.request_leverage(self.me, self.actor, services.own_account(self.me, pk, "account"), request.data.get("leverage"))})


class AccountPasswordView(PortalView):
    """A new trading password is emailed to the client and never shown here."""

    def post(self, request, pk):
        reset_password(services.own_account(self.me, pk, "account"), self.actor)
        return Response(status=status.HTTP_204_NO_CONTENT)


# ---- Verification ----------------------------------------------------------------------------
class DocumentsView(PortalView):
    def get(self, request):
        types = DocumentType.objects.filter(form_type="document", enabled=True, deleted=False).exclude(name="Sumsub")
        return Response({
            "types": list(types.values("id", "name", "required_fields")),
            "documents": DocumentSerializer(self.me.documents.select_related("type")[:MAX_ROWS], many=True).data,
        })

    def post(self, request):
        data = DocumentSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        with transaction.atomic():
            document = data.save(client=self.me)
            services.mark_portal(create_document_task(document, self.actor))
        return Response(DocumentSerializer(document).data, status=201)


class DocumentFileView(PortalView):
    def get(self, request, pk):
        document = Document.objects.filter(client=self.me, pk=pk).first()
        file = document and (document.back_file if request.query_params.get("side") == "back" else document.file)
        if not file:
            raise Http404
        try:
            handle = file.open("rb")
        except FileNotFoundError:
            raise Http404
        name = file.name.rsplit("/", 1)[-1]
        return FileResponse(handle, as_attachment=True, filename=name, content_type=mimetypes.guess_type(name)[0] or "application/octet-stream")


class QuestionnaireView(PortalView):
    def _answer(self, application):
        me = self.me
        known = {"first_name": me.first_name, "middle_name": me.middle_name, "last_name": me.last_name, "phone": me.phone, "second_phone": me.second_phone,
                 "address": me.address, "city": me.city.name if me.city else "", "country": me.country.name if me.country else "", "zipcode": me.zipcode}
        answers = {name: getattr(application, name, {}) or {} for name in questionnaire.SECTIONS}
        done = [name for name, value in answers.items() if value]
        answers["personal"] = {**known, **answers["personal"]}
        state = application.status if application else "Incomplete"
        return Response({"status": state, "locked": state in ("Submitted", "Approved"), "questions": questionnaire.schema(), "answers": answers, "done": done})

    def get(self, request):
        return self._answer(Application.objects.filter(client=self.me).first())

    def post(self, request):
        """{"section": "personal", "answers": {...}} saves one step. {"submit": true} sends the questionnaire to operations."""
        with transaction.atomic():
            application, _ = Application.objects.get_or_create(client=self.me)
            application = Application.objects.select_for_update().get(pk=application.pk)
            if application.status in ("Submitted", "Approved"):
                raise ValidationError("The questionnaire was already submitted.")
            if request.data.get("submit") is True:
                for name in questionnaire.SECTIONS:
                    questionnaire.clean(name, getattr(application, name))
                create_application_task(application, self.actor)
                services.mark_portal(application.task)
            else:
                section = text(request.data, "section")
                setattr(application, section, questionnaire.clean(section, request.data.get("answers")))
                application.save()
                log(self.me, self.actor, f"Questionnaire section '{section}' saved")
        return self._answer(application)


class RequestsView(PortalView):
    def get(self, request):
        return Response(RequestSerializer(visible_requests(self.me)[:MAX_ROWS], many=True).data)


# ---- Funds -----------------------------------------------------------------------------------
def transactions_of(client):
    mine = Q(client=client) | Q(to_client=client, status="Approved")
    return Transaction.objects.filter(mine).select_related("type", "method", "task", "from_account__platform", "to_account__platform")


class FundsView(PortalView):
    """Everything the deposit, withdraw and transfer forms need."""

    def get(self, request):
        me = self.me

        def option(method):
            instruction = getattr(method, "deposit_instruction", None)
            required, optional = services.method_fields(method)
            return {"id": method.pk, "name": method.name, "currency": services.method_currency(method), "kind": services.method_kind(method),
                    "required": sorted(required), "optional": sorted(optional), "deposit_required": [f for f in ("tx_id", "transfer_copy") if f in method.required_fields],
                    "instructions": instruction.text if instruction else ""}

        methods = me.payment_methods.filter(status="Approved").select_related("type", "task")
        withdrawal = {m.pk: m for m in services.manual_methods("Withdrawal")}
        return Response({
            "totals": client_totals(me), "deposit_methods": [option(m) for m in services.manual_methods("Deposit")],
            "payment_types": [option(m) for m in {**{m.pk: m for m in services.manual_methods("Deposit")}, **withdrawal}.values()],
            "payment_methods": PaymentMethodSerializer(methods, many=True).data,
            "needs_verification": settings.PORTAL_WITHDRAWAL_REQUIRES_VERIFICATION and not me.verified,
        })


class TransactionsView(PortalView):
    def get(self, request):
        rows, params = transactions_of(self.me), request.query_params
        if params.get("state") == "pending":
            rows = rows.filter(status="Pending")
        elif params.get("state") == "closed":
            rows = rows.exclude(status="Pending")
        for name, lookup in (("from", "created_at__date__gte"), ("to", "created_at__date__lte")):
            if params.get(name):
                try:
                    day = parse_date(params[name])
                except ValueError:
                    day = None
                if day is None:
                    raise ValidationError({name: "Enter a valid date."})
                rows = rows.filter(**{lookup: day})
        if params.get("account", "").isdigit():
            account = services.own_account(self.me, params["account"], "account")
            rows = rows.filter(Q(from_account=account) | Q(to_account=account))
        return Response(TransactionSerializer(rows[:MAX_ROWS], many=True, context={"client": self.me}).data)


class MoneyView(PortalView):
    operation = None

    def post(self, request):
        data = AmountSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        row = type(self).operation(self.me, self.actor, data.validated_data)
        return Response(TransactionSerializer(row, context={"client": self.me}).data, status=201)


class DepositView(MoneyView):
    operation = staticmethod(services.deposit)


class WithdrawView(MoneyView):
    operation = staticmethod(services.withdraw)


class TransferView(MoneyView):
    operation = staticmethod(services.transfer)


class CancelView(PortalView):
    def post(self, request, pk):
        services.cancel_request(self.me, self.actor, pk)
        return Response(status=status.HTTP_204_NO_CONTENT)


class PaymentMethodsView(PortalView):
    def get(self, request):
        rows = ClientPaymentMethod.objects.filter(client=self.me).select_related("type", "task")
        return Response(PaymentMethodSerializer(rows[:MAX_ROWS], many=True).data)

    def post(self, request):
        return Response(PaymentMethodSerializer(services.add_payment_method(self.me, self.actor, request.data)).data, status=201)


# ---- Trades and experts ----------------------------------------------------------------------
class TradesView(PortalView):
    def get(self, request):
        rows = Trade.objects.filter(account__client=self.me).select_related("symbol", "account")
        return Response(TradeSerializer(rows[:MAX_ROWS], many=True).data)


class ExpertsView(PortalView):
    """Experts are shown by account number only: a client never sees the name of another client."""

    def get(self, request):
        me = self.me
        links = {}
        for link in PammLink.objects.filter(investor_account__client=me, active=True).select_related("investor_account"):
            links.setdefault(link.trader_account_id, []).append({"id": link.investor_account_id, "login": link.investor_account.login})
        rows = [{
            "id": e.pk, "name": e.client.pamm_campaign or f"Expert {e.login}", "login": e.login, "currency": e.currency, "performance_fee": str(e.client.performance_fee),
            "followers": e.investor_links.filter(active=True).count(), "following": links.get(e.pk, []),
        } for e in services.experts().exclude(client=me)]
        return Response({"experts": rows, "trades": Trade.objects.filter(account_id__in=links).count()})

    def post(self, request):
        """{"expert": 1, "account": 2} follows, {"account": 2, "unfollow": true} stops following. Both wait for approval."""
        if request.data.get("unfollow") is True:
            services.unfollow_expert(self.me, self.actor, request.data.get("account"))
        else:
            services.follow_expert(self.me, self.actor, request.data.get("expert"), request.data.get("account"))
        return Response({"result": "requested"}, status=201)
