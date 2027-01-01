from django.test import TestCase
from rest_framework.exceptions import ValidationError

from accounts.models import Department, User
from clients import services
from clients.models import Client


class VisibilityTests(TestCase):
    def setUp(self):
        self.department = Department.objects.create(name="Sales")
        self.user, self.other = User.objects.create_user("a", password="x"), User.objects.create_user("b", password="x")
        self.user.departments.add(self.department)
        self.other.departments.add(self.department)
        self.mine = Client.objects.create(first_name="M", last_name="X", email="m@example.com", manager=self.user)
        self.theirs = Client.objects.create(first_name="T", last_name="X", email="t@example.com", manager=self.other, state="Trader")

    def visible(self):
        return set(services.visible_clients(User.objects.get(pk=self.user.pk)).values_list("email", flat=True))

    def test_assigned_filters_and_all(self):
        self.assertEqual(self.visible(), {"m@example.com"})
        User.objects.filter(pk=self.user.pk).update(role="Manager")
        self.assertEqual(len(self.visible()), 2)
        User.objects.filter(pk=self.user.pk).update(role="Employee")
        self.department.access_type, self.department.filters = Department.Access.FILTERS, {"client_states": ["IB"]}
        self.department.save()
        self.assertEqual(self.visible(), {"m@example.com"})
        self.department.access_type = Department.Access.ALL
        self.department.save()
        self.assertEqual(len(self.visible()), 2)

    def test_changes_are_logged(self):
        services.update_client(self.mine, {"is_test_profile": True}, self.user)
        self.assertIn("Test Profile changed from 'NO' to 'YES'", self.mine.logs.values_list("note", flat=True))

    def test_global_search_needs_four_characters(self):
        with self.assertRaises(ValidationError):
            services.global_search(Client.objects.all(), "name", "contains", "abc")


class AdvancedFilterTests(TestCase):
    """The "Apply Filters" dialog: OR between the general filters, include / exclude per section."""

    def setUp(self):
        self.a = Client.objects.create(first_name="Ann", last_name="One", email="ann@example.com", client_status="New")
        self.b = Client.objects.create(first_name="Bob", last_name="Two", email="bob@example.com", client_status="Verified", is_ib=True)

    def ids(self, **params):
        return set(services.filter_clients(Client.objects.all(), params).values_list("pk", flat=True))

    def test_general_filters_are_joined_with_or(self):
        self.assertEqual(self.ids(names="Ann", emails="bob@"), {self.a.pk, self.b.pk})

    def test_status_section_include_exclude_off(self):
        self.assertEqual(self.ids(client_status="Verified"), {self.b.pk})
        self.assertEqual(self.ids(client_status="Verified", status_mode="exclude"), {self.a.pk})
        self.assertEqual(self.ids(client_status="Verified", status_mode="off"), {self.a.pk, self.b.pk})

    def test_every_client_boolean_runs(self):
        for name in services.BOOLEANS:
            self.ids(client_booleans=name)
        self.assertEqual(self.ids(client_booleans="is_ib"), {self.b.pk})
