import csv
from decimal import Decimal

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from accounts.models import Department, DepartmentPermission, Feature
from company.models import City, Country, Currency, DocumentType, EmailType, KYCRule, Language, Lookup, Region
from company.services import save_settings
from funding.models import TransactionType
from ibs.models import Campaign
from trading.models import AccountGroup, AccountType, Platform, Symbol, TradingAccount

from . import _data as data


class Command(BaseCommand):
    help = "Loads the lists of the old CRM (statuses, permissions, platforms, countries...). Safe to run again."

    def add_arguments(self, parser):
        parser.add_argument("--cities", help="CSV file with the columns country,city")
        parser.add_argument("--demo", action="store_true", help="Also create fictional clients and requests. Never use in production.")

    @transaction.atomic
    def handle(self, *args, **options):
        for group, text in data.FEATURES.items():
            for item in text.replace("\n", ";").split(";"):
                pk, name, action = item.split("|")
                Feature.objects.update_or_create(pk=int(pk), defaults={"name": name, "group": group, "action_id": int(action)})
        for name in data.REGIONS:
            Region.objects.get_or_create(name=name)
        for line in data.COUNTRIES.strip().splitlines():
            name, symbol, code, region = line.split("|")
            Country.objects.get_or_create(name=name, defaults={"symbol": symbol, "phone_code": code, "region": region})
        for code, name in data.LANGUAGES:
            Language.objects.get_or_create(code=code, defaults={"full_name": name})
        for name in data.CURRENCIES:
            Currency.objects.get_or_create(name=name)
        for kind, names in data.LOOKUPS.items():
            for order, name in enumerate(names):
                Lookup.objects.get_or_create(kind=kind, name=name, defaults={"ordering": order})
        for order, (name, form, used, required) in enumerate(data.DOCUMENT_TYPES, start=1):
            DocumentType.objects.get_or_create(name=name, defaults={"form_type": form, "used_as": used, "required_fields": required, "ordering": order})
        for name, kind, sign in data.TRANSACTION_TYPES:
            TransactionType.objects.get_or_create(name=name, defaults={"kind": kind, "sign": sign})
        for name in data.EMAIL_TYPES:
            EmailType.objects.get_or_create(name=name)
        EmailType.objects.get_or_create(name="Welcome Email", defaults={"trigger": "Auto", "subject": "Welcome", "body": "Hello {first_name},\n\nWelcome."})
        KYCRule.objects.get_or_create(name="Default Rule", defaults={"is_default": True, "requirements": ["ID", "Proof of Address", "Questionnaire"]})
        KYCRule.objects.get_or_create(name="Sumsub", defaults={"requirements": ["Sumsub"]})
        for name, kind, is_pamm, types in data.PLATFORMS:
            platform, _ = Platform.objects.get_or_create(name=name, defaults={"kind": kind, "is_pamm": is_pamm})
            for type_name, currency, demo in types:
                AccountType.objects.get_or_create(platform=platform, name=type_name, currency=currency, defaults={"is_demo": demo})
            if kind == "MT5":
                for group in data.GROUPS:
                    AccountGroup.objects.get_or_create(platform=platform, name=group, defaults={"currency": "ZAR" if group.endswith("Z") else "USD"})
                for name_, category, size, point in data.SYMBOLS:
                    Symbol.objects.get_or_create(platform=platform, name=name_, defaults={"category": category, "contract_size": size, "point": Decimal(point)})
        wallet = Platform.objects.get(name="Wallet")
        TradingAccount.objects.get_or_create(platform=wallet, login="C-USD", defaults={"role": "company", "currency": "USD", "note": "Company wallet"})
        TradingAccount.objects.get_or_create(platform=wallet, login="CLR-USD", defaults={"role": "clearing", "currency": "USD", "note": "Clearing account"})
        for name, kind in data.DEPARTMENTS:
            department, created = Department.objects.get_or_create(name=name, defaults={"type": kind})
            if created and name == "Owners":
                department.access_type = Department.Access.ALL
                department.save()
                DepartmentPermission.objects.bulk_create(DepartmentPermission(department=department, feature=f, level=2) for f in Feature.objects.all())
            if created and name == "Read-only":
                department.access_type = Department.Access.ALL
                department.save()
                DepartmentPermission.objects.bulk_create(DepartmentPermission(department=department, feature=f, level=1) for f in Feature.objects.filter(action_id=2))
        Campaign.objects.get_or_create(name="Default Campaign", defaults={"is_default": True})
        save_settings({"company_name": "Bof asset managment"})
        if options["cities"]:
            self.load_cities(options["cities"])
        if options["demo"]:
            self.demo()
        self.stdout.write(self.style.SUCCESS("CRM data is ready. Create your login with: python manage.py createsuperuser"))

    def load_cities(self, path):
        countries = {c.name: c for c in Country.objects.all()}
        with open(path, encoding="utf-8-sig", newline="") as handle:
            for number, row in enumerate(csv.DictReader(handle), start=2):
                country = countries.get((row.get("country") or "").strip())
                if country is None or not row.get("city"):
                    raise CommandError(f"Line {number}: unknown country or empty city.")
                City.objects.get_or_create(name=row["city"].strip(), country=country)

    def demo(self):
        from accounts.models import User
        from clients.models import Client
        from clients.services import create_client
        from funding.services import create_transaction
        from trading.services import open_account

        actor = User.objects.filter(is_superuser=True).first()
        if actor is None:
            raise CommandError("Create a superuser first, then run seed_crm --demo.")
        people = [("Demo", "Alpha", "Trader"), ("Demo", "Bravo", "IB"), ("Demo", "Charlie", "Lead"), ("Demo", "Delta", "Client")]
        for index, (first, last, state) in enumerate(people):
            email = f"{last.lower()}@example.com"
            if Client.objects.filter(email=email).exists():
                continue
            client = create_client(
                {"first_name": first, "last_name": last, "email": email, "phone": f"+1 555 010{index}", "manager": actor,
                 "country": Country.objects.get(name="South Africa"), "kyc_rule": KYCRule.objects.get(name="Default Rule")},
                actor, state=state, is_trader=state == "Trader", is_ib=state == "IB", is_test_profile=True,
            )
            if state != "Lead":
                wallet = open_account(client, AccountType.objects.get(platform__name="Wallet", currency="USD"), actor)
                create_transaction(actor, type=TransactionType.objects.get(name="Deposit as Payment"), client=client, to_account=wallet,
                                   method=DocumentType.objects.get(name="Wire Transfer (USD)"), amount_requested=Decimal("1000"))
