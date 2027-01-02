import re
import shutil
import tempfile
import time
from datetime import timedelta
from decimal import Decimal
from unittest.mock import patch

from django.core import mail
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import override_settings
from rest_framework.test import APIClient, APITestCase

from accounts.models import LoginHistory, User
from accounts.services import totp_code
from clients.models import Client, Communication
from clients.services import portal_link, set_portal_password
from company.models import Country, DocumentType, Language
from company.services import save_settings
from funding.models import ClientPaymentMethod
from ibs.models import IBLink
from portal.models import EmailCode, TwoFactor
from tasks.models import Task
from tasks.services import set_status
from trading.models import AccountGroup, AccountType, AccountTypeRule, TradingAccount

MEDIA = tempfile.mkdtemp()
URL = "/api/v1/portal/"
PASSWORD = "Strong_pass1"
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 20


@override_settings(MEDIA_ROOT=MEDIA, CLIENT_PORTAL_URL="http://portal.test")
class PortalTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_crm", verbosity=0)
        cls.staff = User.objects.create_superuser("root", password="x")
        cls.country = Country.objects.get(name="South Africa")

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA, ignore_errors=True)

    @override_settings(PORTAL_REGISTRATION_OPEN=False)
    def test_closed_registration_creates_nobody(self):
        before = Client.objects.count()
        self.assertFalse(self.client.get(URL + "config/").data["registration_open"])
        for path in ("auth/register/", "auth/email-code/"):
            response = self.client.post(URL + path, {"email": "new@example.com", "password": PASSWORD}, format="json")
            self.assertEqual(response.status_code, 400)
            self.assertIn("closed", str(response.data))
        self.assertEqual(Client.objects.count(), before)

    def register(self, email="ann@example.com", **extra):
        data = {"first_name": "Ann", "last_name": "Lee", "email": email, "password": PASSWORD, "country": self.country.pk, "phone": "+27 1", "language": Language.objects.get(code="en").pk, **extra}
        return APIClient().post(URL + "auth/register/", data, format="json")

    def signed_in(self, email="ann@example.com"):
        answer = self.register(email)
        self.assertEqual(answer.status_code, 201, answer.data)
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f"Bearer {answer.data['access']}")
        api.tokens, api.me = answer.data, Client.objects.get(email=email)
        return api

    def send(self, api, path, data=None, code=201, **kw):
        answer = api.post(URL + path, data or {}, format=kw.get("format", "json"))
        self.assertEqual(answer.status_code, code, getattr(answer, "data", ""))
        return answer.data

    def approve(self, task_id):
        return set_status(task_id, Task.Status.APPROVED, self.staff, silent=True)

    def wallet(self, api, balance=0, name="Usd Wallet"):
        self.send(api, "accounts/", {"account_type": AccountType.objects.get(name=name).pk})
        account = api.me.accounts.get(account_type__name=name)
        TradingAccount.objects.filter(pk=account.pk).update(balance=balance)
        return account

    # ---- sign in
    def test_register_follows_the_crm_settings_and_ib_link(self):
        ib = Client.objects.create(first_name="I", last_name="B", email="ib@example.com", is_ib=True, manager=self.staff)
        link = IBLink.objects.create(client=ib, name="Site")
        self.assertEqual(self.register(ib=link.code).status_code, 201)
        row = Client.objects.get(email="ann@example.com")
        self.assertEqual((row.ib_parent, row.manager, row.creation_method, row.kyc_rule.name), (ib, self.staff, "Portal", "Default Rule"))
        self.assertEqual(link.registrations.count(), 1)
        self.assertIn("email", self.register(email="ANN@example.com").data)
        self.assertIn("password", self.register(email="b@example.com", password="weakpassword").data)
        self.assertIn("phone", self.register(email="b@example.com", phone="").data)

    def test_register_ignores_internal_fields(self):
        self.register(verified=True, state="IB", is_ib=True, manager=self.staff.pk)
        row = Client.objects.get(email="ann@example.com")
        self.assertEqual((row.verified, row.is_ib, row.manager), (False, False, None))

    def test_wrong_passwords_are_throttled(self):
        self.register()
        for _ in range(5):
            self.assertEqual(APIClient().post(URL + "auth/login/", {"email": "ann@example.com", "password": "no"}).status_code, 401)
        self.assertEqual(APIClient().post(URL + "auth/login/", {"email": "ann@example.com", "password": PASSWORD}).status_code, 429)
        self.assertEqual(LoginHistory.objects.filter(side="client", success=False).count(), 5)

    def test_client_and_employee_tokens_are_not_interchangeable(self):
        api = self.signed_in()
        self.assertEqual(api.get("/api/v1/clients/").status_code, 401)
        self.assertEqual(api.get("/api/v1/auth/me/").status_code, 401)
        staff = APIClient().post("/api/v1/auth/login/", {"username": "root", "password": "x"}).data
        other = APIClient()
        other.credentials(HTTP_AUTHORIZATION=f"Bearer {staff['access']}")
        self.assertEqual(other.get(URL + "me/").status_code, 401)
        self.assertEqual(APIClient().get(URL + "me/").status_code, 401)

    def test_refresh_works_once_and_logout_ends_access(self):
        api = self.signed_in()
        new = self.send(APIClient(), "auth/refresh/", {"refresh": api.tokens["refresh"]}, 200)
        self.send(APIClient(), "auth/refresh/", {"refresh": api.tokens["refresh"]}, 401)
        self.send(api, "auth/logout/", code=204)
        self.assertEqual(api.get(URL + "me/").status_code, 401)
        self.send(APIClient(), "auth/refresh/", {"refresh": new["refresh"]}, 401)

    def test_disabling_or_a_crm_password_reset_signs_out(self):
        api = self.signed_in()
        Client.objects.filter(pk=api.me.pk).update(disabled=True)
        self.assertEqual(api.get(URL + "me/").status_code, 401)
        Client.objects.filter(pk=api.me.pk).update(disabled=False)
        self.assertEqual(api.get(URL + "me/").status_code, 200)
        set_portal_password(api.me, self.staff)
        self.assertEqual(api.get(URL + "me/").status_code, 401)

    def test_reset_link_works_once_and_is_hidden_from_staff(self):
        self.register()
        mail.outbox.clear()
        self.send(APIClient(), "auth/forgot/", {"email": "nobody@example.com"}, 200)
        self.assertEqual(len(mail.outbox), 0)
        self.send(APIClient(), "auth/forgot/", {"email": "ann@example.com"}, 200)
        pk, token = re.search(r"id=(\d+)&token=(\S+)", mail.outbox[0].body).groups()
        self.assertFalse(Communication.objects.filter(body__contains=token).exists())
        self.send(APIClient(), "auth/reset/", {"id": pk, "token": token, "password": "New_strong2"}, 204)
        self.send(APIClient(), "auth/reset/", {"id": pk, "token": token, "password": "New_strong3"}, 400)
        self.send(APIClient(), "auth/login/", {"email": "ann@example.com", "password": "New_strong2"}, 200)

    def test_change_password_keeps_this_browser_only(self):
        api = self.signed_in()
        other = self.send(APIClient(), "auth/login/", {"email": "ann@example.com", "password": PASSWORD}, 200)
        self.send(api, "auth/password/", {"current_password": "bad", "new_password": "New_strong2"}, 400)
        self.send(api, "auth/password/", {"current_password": PASSWORD, "new_password": "New_strong2"}, 204)
        self.assertEqual(api.get(URL + "me/").status_code, 200)
        self.send(APIClient(), "auth/refresh/", {"refresh": other["refresh"]}, 401)

    def test_crm_view_is_read_only_without_write(self):
        row = self.signed_in().me
        token = portal_link(row, self.staff, False).split("token=")[1]
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f"Bearer {self.send(APIClient(), 'auth/crm-view/', {'token': token}, 200)['access']}")
        self.assertEqual(api.get(URL + "me/").data["opened_by"], self.staff.name)
        self.assertEqual(api.patch(URL + "me/", {"telegram_id": "x"}, format="json").status_code, 403)
        self.send(APIClient(), "auth/crm-view/", {"token": token + "x"}, 401)

    # ---- email code, captcha, two-factor
    def test_registration_with_an_email_code(self):
        save_settings({"verification_before_reg_enabled": "Active"})
        self.assertIn("code", self.register().data)
        mail.outbox.clear()
        self.send(APIClient(), "auth/email-code/", {"email": "Ann@example.com"}, 204)
        self.send(APIClient(), "auth/email-code/", {"email": "ann@example.com"}, 429)
        code = re.search(r"\d{6}", mail.outbox[0].body).group()
        wrong = "000000" if code != "000000" else "111111"
        self.assertIn("code", self.register(code=wrong).data)
        self.assertIn("code", self.register(email="other@example.com", code=code).data)
        self.assertEqual(self.register(code=code).status_code, 201)
        self.assertFalse(EmailCode.objects.exists())

    def test_email_code_expires_after_five_wrong_tries_or_ten_minutes(self):
        save_settings({"verification_before_reg_enabled": "Active"})
        self.send(APIClient(), "auth/email-code/", {"email": "ann@example.com"}, 204)
        code = re.search(r"\d{6}", mail.outbox[-1].body).group()
        EmailCode.objects.update(tries=5)
        self.assertEqual(self.register(code=code).status_code, 400)
        row = EmailCode.objects.get()
        EmailCode.objects.update(tries=0, sent_at=row.sent_at - timedelta(minutes=11))
        self.assertEqual(self.register(code=code).status_code, 400)
        self.send(APIClient(), "auth/email-code/", {"email": "ann@example.com"}, 204)

    def captcha(self, **extra):
        save_settings({"recaptcha_global_status": "Active", "recaptcha_portal_status": "Active", "recaptcha_portal_login_status": "Active",
                       "recaptcha_portal_registration_status": "Active", "recaptcha_public_key": "pub", "recaptcha_private_key": "priv", **extra})

    def test_captcha_on_registration_and_after_failed_logins(self):
        self.captcha()
        self.assertNotIn("priv", str(APIClient().get(URL + "config/").data))
        self.assertIn("captcha", self.register().data)
        with patch("portal.security.urlopen") as google:
            google.return_value.__enter__.return_value.read.return_value = b'{"success": false}'
            self.assertIn("captcha", self.register(captcha="t").data)
            google.return_value.__enter__.return_value.read.return_value = b'{"success": true}'
            self.assertEqual(self.register(captcha="t").status_code, 201)
            bad, good = {"email": "ann@example.com", "password": "no"}, {"email": "ann@example.com", "password": PASSWORD}
            answers = [self.send(APIClient(), "auth/login/", bad, 401)["needs_captcha"] for _ in range(3)]
            self.assertEqual([str(a) for a in answers], ["False", "False", "True"])
            self.assertIn("captcha", self.send(APIClient(), "auth/login/", good, 400))
            self.send(APIClient(), "auth/login/", {**good, "captcha": "t"}, 200)
            google.side_effect = OSError
            self.send(APIClient(), "auth/login/", {**good, "captcha": "t"}, 400)

    def test_captcha_without_keys_stays_off(self):
        self.captcha(recaptcha_private_key="")
        self.assertEqual(self.register().status_code, 201)

    def test_two_factor_login(self):
        api = self.signed_in()
        good = {"email": "ann@example.com", "password": PASSWORD}
        secret = self.send(api, "auth/2fa/", {"step": "start"}, 200)["secret"]
        self.send(APIClient(), "auth/login/", good, 200)  # not on before it is confirmed
        now = time.time()
        self.send(api, "auth/2fa/", {"step": "enable", "code": "abc"}, 400)
        self.send(api, "auth/2fa/", {"step": "enable", "code": totp_code(secret, now - 30)}, 200)
        api.me.refresh_from_db()
        self.assertTrue(api.me.portal_2fa_enabled)
        self.assertIn("needs_code", self.send(APIClient(), "auth/login/", good, 401))
        self.assertEqual(LoginHistory.objects.filter(action="Login", success=False).count(), 0)
        code = totp_code(secret, now)
        self.send(APIClient(), "auth/login/", {**good, "code": "000000x"}, 401)
        self.send(APIClient(), "auth/login/", {**good, "code": code}, 200)
        self.send(APIClient(), "auth/login/", {**good, "code": code}, 401)  # a code works once
        self.send(api, "auth/2fa/", {"step": "disable", "code": code}, 400)
        self.send(api, "auth/2fa/", {"step": "disable", "code": totp_code(secret, now + 30)}, 200)
        self.send(APIClient(), "auth/login/", good, 200)

    def test_staff_can_reset_a_lost_phone(self):
        api = self.signed_in()
        TwoFactor.objects.create(client=api.me, secret="A" * 32)
        api.me.refresh_from_db()
        self.assertTrue(api.me.portal_2fa_enabled)
        TwoFactor.objects.all().delete()
        api.me.refresh_from_db()
        self.assertFalse(api.me.portal_2fa_enabled)

    # ---- profile and verification
    def test_profile_changes(self):
        api = self.signed_in()
        self.assertEqual(api.patch(URL + "me/", {"time_zone": "Asia/Karachi"}, format="json").data["result"], "saved")
        self.assertEqual(api.patch(URL + "me/", {"last_name": "Ray"}, format="json").data["result"], "requested")
        self.assertEqual(api.patch(URL + "me/", {"last_name": "Roy"}, format="json").status_code, 400)
        self.assertEqual(api.patch(URL + "me/", {"verified": True}, format="json").status_code, 400)
        self.assertEqual(api.patch(URL + "me/", {"email": "z@example.com"}, format="json").status_code, 400)
        api.me.refresh_from_db()
        self.assertEqual((api.me.last_name, api.me.time_zone), ("Lee", "Asia/Karachi"))
        self.approve(api.me.tasks.get(topic="Change Info").pk)
        api.me.refresh_from_db()
        self.assertEqual(api.me.last_name, "Ray")

    def upload(self, api, name, code=201, content=PNG, filename="id.png", **extra):
        data = {"type": DocumentType.objects.get(name=name).pk, "file": SimpleUploadedFile(filename, content), **extra}
        return self.send(api, "documents/", data, code, format="multipart")

    def test_full_verification(self):
        api = self.signed_in()
        self.upload(api, "ID", 400, content=b"<script>alert(1)</script>")
        self.upload(api, "ID", 400, filename="id.html")
        self.assertIn("address", self.upload(api, "Proof of Address", 400))
        self.upload(api, "Passport")
        self.upload(api, "Proof of Address", address="1 Road")
        self.send(api, "questionnaire/", {"submit": True}, 400)
        personal = {"first_name": "Ann", "last_name": "Lee", "date_of_birth": "2020-01-01", "country": "South Africa", **{
            f"us_{k}": "NO" for k in ("citizen", "birthplace", "address", "instructions", "care_of", "attorney")}}
        self.assertIn("date_of_birth", self.send(api, "questionnaire/", {"section": "personal", "answers": personal}, 400))
        personal["date_of_birth"] = "1990-01-01"
        self.send(api, "questionnaire/", {"section": "personal", "answers": personal}, 200)
        self.send(api, "questionnaire/", {"section": "funding", "answers": {"annual_income": "1", "net_worth": "1", "source_of_funds": "Salary", "expected_deposit": "1"}}, 200)
        self.send(api, "questionnaire/", {"section": "experience", "answers": {"years": "None", "frequency": "Never", "risk": "Yes"}}, 200)
        self.assertTrue(self.send(api, "questionnaire/", {"submit": True}, 200)["locked"])
        self.send(api, "questionnaire/", {"section": "funding", "answers": {}}, 400)
        for task in api.me.tasks.all():
            self.assertEqual(task.initiated_on, "Portal")
            self.approve(task.pk)
        self.assertTrue(api.get(URL + "me/").data["verified"])

    def test_another_client_cannot_read_or_use_my_things(self):
        ann, bob = self.signed_in(), self.signed_in("bob@example.com")
        document, wallet = self.upload(ann, "ID"), self.wallet(ann, 100)
        mine = self.wallet(bob, 50)
        self.assertEqual(ann.get(f"{URL}documents/{document['id']}/file/").status_code, 200)
        self.assertEqual(bob.get(f"{URL}documents/{document['id']}/file/").status_code, 404)
        self.assertEqual(bob.get(URL + "documents/").data["documents"], [])
        self.send(bob, "transfer/", {"from_account": wallet.pk, "to_account": mine.pk, "amount": "5"}, 400)
        self.send(bob, f"accounts/{wallet.pk}/password/", code=400)
        self.assertEqual(bob.get(f"{URL}transactions/?account={wallet.pk}").status_code, 400)

    # ---- accounts
    def test_accounts_follow_the_rules(self):
        api = self.signed_in()
        names = [p["name"] for p in api.get(URL + "account-types/").data]
        self.assertIn("Wallet", names)
        self.assertNotIn("IB Wallet", names)
        self.wallet(api)
        self.send(api, "accounts/", {"account_type": AccountType.objects.get(name="Usd Wallet").pk}, 400)
        vip = AccountType.objects.filter(name="VIP").first()
        self.assertEqual(self.send(api, "accounts/", {"account_type": vip.pk})["result"], "requested")
        rule = AccountTypeRule.objects.create(account_type=vip, name="R", leverages=[100, 200], disclosure_enabled=True, default_group=AccountGroup.objects.first())
        self.send(api, "accounts/", {"account_type": vip.pk, "leverage": 200}, 400)
        self.send(api, "accounts/", {"account_type": vip.pk, "leverage": 500, "accepted": True}, 400)
        self.assertEqual(self.send(api, "accounts/", {"account_type": vip.pk, "leverage": 200, "accepted": True})["result"], "opened")
        account = api.me.accounts.get(account_type=vip)
        self.assertEqual(self.send(api, f"accounts/{account.pk}/leverage/", {"leverage": 100}, 200)["result"], "requested")
        self.approve(api.me.tasks.get(topic="Leverage").pk)
        account.refresh_from_db()
        self.assertEqual(account.leverage, 100)
        rule.countries.add(Country.objects.get(name="Pakistan"))
        self.send(api, "accounts/", {"account_type": vip.pk, "leverage": 200, "accepted": True}, 400)

    @override_settings(TRADING_GATEWAY="trading.services.UnconfiguredGateway")
    def test_platforms_without_a_connector_are_not_offered(self):
        self.assertEqual({p["name"] for p in self.signed_in().get(URL + "account-types/").data}, {"Wallet", "PAMM Performance"})

    # ---- money
    def test_deposit_waits_for_staff(self):
        api = self.signed_in()
        wallet = self.wallet(api)
        wire, zar = (DocumentType.objects.get(name=f"Wire Transfer ({c})").pk for c in ("USD", "ZAR"))
        base = {"to_account": wallet.pk, "method": wire, "amount": "100.00", "tx_id": "REF1"}
        self.send(api, "deposit/", {**base, "amount": "-1"}, 400)
        self.send(api, "deposit/", {**base, "method": zar}, 400)
        self.send(api, "deposit/", {**base, "method": DocumentType.objects.get(name="Payok").pk}, 400)
        row = self.send(api, "deposit/", base)
        self.send(api, "deposit/", base, 400)
        wallet.refresh_from_db()
        self.assertEqual((wallet.balance, row["status"]), (0, "Pending"))
        self.approve(api.me.transactions.get().task_id)
        wallet.refresh_from_db()
        self.assertEqual(wallet.balance, Decimal("100"))
        self.assertEqual(api.get(URL + "dashboard/").data["transactions"][0]["status"], "Approved")

    def test_required_fields_of_a_payment_method_are_enforced(self):
        api = self.signed_in()
        wallet, wire = self.wallet(api), DocumentType.objects.get(name="Wire Transfer (USD)")
        wire.required_fields, wire.notify_ops_by_email = ["iban", "tx_id", "transfer_copy"], True
        wire.save()
        save_settings({"ops_issues_email": "ops@example.com"})
        option = next(m for m in api.get(URL + "funds/").data["deposit_methods"] if m["id"] == wire.pk)
        self.assertIn("iban", option["required"])
        bank = {"type": wire.pk, "holder_name": "A", "bank_name": "B", "swift": "S", "account_number": "1"}
        self.assertIn("iban", self.send(api, "payment-methods/", bank, 400))
        base = {"to_account": wallet.pk, "method": wire.pk, "amount": "10"}
        self.assertEqual(set(self.send(api, "deposit/", base, 400)), {"tx_id", "transfer_copy"})
        mail.outbox.clear()
        with self.captureOnCommitCallbacks(execute=True):
            self.send(api, "deposit/", {**base, "tx_id": "R", "transfer_copy": SimpleUploadedFile("a.png", PNG)}, format="multipart")
        self.assertEqual(mail.outbox[0].to, ["ops@example.com"])

    def test_withdrawal_needs_verification_and_an_approved_method(self):
        api = self.signed_in()
        wallet = self.wallet(api, 100)
        method = self.send(api, "payment-methods/", {"type": DocumentType.objects.get(name="Wire Transfer (USD)").pk, "holder_name": "Ann", "bank_name": "B",
                                                     "swift": "S", "account_number": "123456789"})
        self.assertEqual(method["account"], "•••• 6789")
        data = {"from_account": wallet.pk, "payment_method": method["id"], "amount": "80"}
        self.send(api, "withdraw/", data, 400)
        Client.objects.filter(pk=api.me.pk).update(verified=True)
        self.send(api, "withdraw/", data, 400)
        self.approve(ClientPaymentMethod.objects.get().task_id)
        row = self.send(api, "withdraw/", data)
        self.assertIn("amount", self.send(api, "withdraw/", {**data, "amount": "30"}, 400))  # the first request reserves the money
        self.assertEqual(api.get(URL + "accounts/").data[0]["available"], "20.00")
        self.send(api, f"transactions/{row['id']}/cancel/", code=204)
        self.send(api, f"transactions/{row['id']}/cancel/", code=400)
        self.assertEqual(api.get(URL + "accounts/").data[0]["available"], "100.00")

    def test_transfer_between_own_accounts(self):
        api = self.signed_in()
        usd, zar = self.wallet(api, 100), self.wallet(api, 0, "ZAR Wallet")
        self.send(api, "transfer/", {"from_account": usd.pk, "to_account": zar.pk, "amount": "10"}, 400)
        self.send(api, "accounts/", {"account_type": AccountType.objects.get(name="PAMM").pk})
        self.approve(api.me.tasks.get(topic="New Account").pk)
        pamm = api.me.accounts.get(platform__kind="PAMM")
        row = self.send(api, "transfer/", {"from_account": usd.pk, "to_account": pamm.pk, "amount": "40"})
        self.assertEqual(row["sub_type"], "PAMM Deposit")
        self.approve(api.me.transactions.get().task_id)
        usd.refresh_from_db()
        pamm.refresh_from_db()
        self.assertEqual((usd.balance, pamm.balance), (Decimal("60"), Decimal("40")))

    # ---- experts, requests
    def test_follow_and_unfollow_an_expert(self):
        api = self.signed_in()
        expert = Client.objects.create(first_name="Secret", last_name="Name", email="e@example.com", performance_fee=20)
        pamm = AccountType.objects.get(name="PAMM")
        trader = TradingAccount.objects.create(client=expert, platform=pamm.platform, account_type=pamm, login="9000", is_pamm_trader=True)
        mine = TradingAccount.objects.create(client=api.me, platform=pamm.platform, account_type=pamm, login="9001")
        self.assertNotIn("Secret", str(api.get(URL + "experts/").data))
        self.send(api, "experts/", {"expert": trader.pk, "account": mine.pk})
        self.send(api, "experts/", {"expert": trader.pk, "account": mine.pk}, 400)
        self.approve(api.me.tasks.get(topic="PAMM Link Request").pk)
        self.assertEqual(api.get(URL + "experts/").data["experts"][0]["following"][0]["login"], "9001")
        self.send(api, "experts/", {"account": mine.pk, "unfollow": True})
        self.approve(api.me.tasks.get(topic="PAMM Unlink Request").pk)
        self.assertEqual(api.get(URL + "experts/").data["experts"][0]["following"], [])

    def test_decline_reason_is_shown_unless_silent(self):
        api = self.signed_in()
        self.upload(api, "ID")
        self.upload(api, "Passport")
        first, second = api.me.tasks.order_by("id")
        set_status(first.pk, Task.Status.NOT_APPROVED, self.staff, reason="Blurred")
        set_status(second.pk, Task.Status.NOT_APPROVED, self.staff, reason="Internal", silent=True)
        self.assertEqual([r["reason"] for r in api.get(URL + "requests/").data], ["", "Blurred"])
        self.assertEqual(len(api.get(URL + "notifications/").data), 1)
