from rest_framework.test import APITestCase

from accounts.models import Department, DepartmentPermission, Feature, LoginHistory, User


class LoginTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user("ana", password="Str0ng-pass!")

    def login(self, password):
        return self.client.post("/api/v1/auth/login/", {"username": "ana", "password": password})

    def test_login_and_me(self):
        token = self.login("Str0ng-pass!").data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        self.assertEqual(self.client.get("/api/v1/auth/me/").data["username"], "ana")

    def test_failed_logins_are_recorded_and_throttled(self):
        for _ in range(5):
            self.assertEqual(self.login("wrong").status_code, 401)
        self.assertEqual(LoginHistory.objects.filter(success=False).count(), 5)
        self.assertEqual(self.login("Str0ng-pass!").status_code, 429)


class EscalationTests(APITestCase):
    def setUp(self):
        self.mine, self.owners = Department.objects.create(name="HR"), Department.objects.create(name="Owners")
        for name in ("Employee List", "Operators List: Edit Operator"):
            DepartmentPermission.objects.create(department=self.mine, feature=Feature.objects.create(name=name), level=2)
        self.user = User.objects.create_user("hr", password="x")
        self.user.departments.add(self.mine)
        self.client.force_authenticate(self.user)

    def test_cannot_assign_a_department_you_are_not_in(self):
        response = self.client.patch(f"/api/v1/employees/{self.user.pk}/", {"departments": [self.mine.pk, self.owners.pk]}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_no_permission_no_access(self):
        self.assertEqual(self.client.get("/api/v1/departments/").status_code, 403)
