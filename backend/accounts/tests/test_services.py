from django.test import SimpleTestCase, TestCase
from rest_framework.exceptions import ValidationError

from accounts import services
from accounts.models import Department, DepartmentPermission, Feature, User
from accounts.permissions import can


class TotpTests(SimpleTestCase):
    def test_rfc_6238_vector(self):
        secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"  # "12345678901234567890"
        self.assertEqual(services.totp_code(secret, at=59, digits=8), "94287082")
        self.assertTrue(services.totp_valid(secret, services.totp_code(secret, at=1000), at=1020))
        self.assertFalse(services.totp_valid(secret, services.totp_code(secret, at=1000), at=1200))


class PermissionTests(TestCase):
    def setUp(self):
        self.feature = Feature.objects.create(name="Config")
        self.department = Department.objects.create(name="Ops")
        self.user = User.objects.create_user("ana", password="x")
        self.user.departments.add(self.department)

    def test_highest_level_wins_and_disabled_departments_do_not_count(self):
        services.set_permission(self.department, self.feature, 2)
        self.assertTrue(can(User.objects.get(pk=self.user.pk), "Config", 2))
        self.department.disabled = True
        self.department.save()
        self.assertFalse(can(User.objects.get(pk=self.user.pk), "Config", 1))

    def test_duplicate_department_copies_permissions(self):
        DepartmentPermission.objects.create(department=self.department, feature=self.feature, level=1)
        copy = services.duplicate_department(self.department)
        self.assertEqual(copy.permissions.get().level, 1)

    def test_cannot_delete_yourself(self):
        with self.assertRaises(ValidationError):
            services.delete_employee(self.user, self.user)
