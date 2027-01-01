from django.core.management import call_command
from django.test import TestCase
from rest_framework.exceptions import ValidationError

from accounts.models import User
from clients.models import Client
from tasks.models import Task
from tasks.services import create_task, dashboard_overview, reassign, set_status
from trading.models import AccountType


class TaskTests(TestCase):
    def setUp(self):
        call_command("seed_crm", verbosity=0)
        self.user, self.other = User.objects.create_superuser("root", password="x"), User.objects.create_user("b", password="x")
        self.owner = Client.objects.create(first_name="A", last_name="B", email="a@example.com", max_allowed_tasks=1)

    def test_new_account_task_opens_the_account(self):
        kind = AccountType.objects.get(platform__name="Wallet", currency="USD")
        task = create_task(self.owner, Task.Topic.NEW_ACCOUNT, self.user, payload={"account_type": kind.pk})
        set_status(task.pk, Task.Status.APPROVED, self.user)
        self.assertEqual(self.owner.accounts.get().account_type, kind)

    def test_pending_limit_and_decline_reason(self):
        task = create_task(self.owner, Task.Topic.LEVERAGE, self.user)
        with self.assertRaises(ValidationError):
            create_task(self.owner, Task.Topic.LEVERAGE, self.user)
        with self.assertRaises(ValidationError):
            set_status(task.pk, Task.Status.NOT_APPROVED, self.user)

    def test_reassign_shows_on_the_dashboard(self):
        task = create_task(self.owner, Task.Topic.LEVERAGE, self.user, assigned_to=self.user)
        reassign(task, self.user, self.other)
        overview = dashboard_overview(self.user)
        self.assertEqual((overview["opened"], overview["reassigned_to_others"]), (1, 1))
