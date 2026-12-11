from rest_framework.test import APITestCase

from accounts.models import User


class AuthApiTests(APITestCase):
    def test_register_login_me_refresh(self):
        res = self.client.post("/api/auth/register/", {
            "email": "New@Student.edu", "full_name": "New Student", "student_no": "2025-1",
            "password": "Libr4ry-pass", "confirm_password": "Libr4ry-pass",
        }, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data["user"]["role"], "student")
        self.assertEqual(res.data["user"]["email"], "new@student.edu")

        login = self.client.post("/api/auth/login/", {"email": "new@student.edu", "password": "Libr4ry-pass"})
        self.assertEqual(login.status_code, 200, login.data)
        self.assertIn("user", login.data)

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")
        self.assertEqual(self.client.get("/api/auth/me/").data["full_name"], "New Student")

        refreshed = self.client.post("/api/auth/refresh/", {"refresh": login.data["refresh"]})
        self.assertEqual(refreshed.status_code, 200)
        self.assertIn("access", refreshed.data)

    def test_register_validation(self):
        User.objects.create_user("taken@student.edu", "x-Pass-123", full_name="T", student_no="9")
        res = self.client.post("/api/auth/register/", {
            "email": "taken@student.edu", "full_name": "A", "student_no": "9",
            "password": "short", "confirm_password": "different",
        }, format="json")
        self.assertEqual(res.status_code, 400)
        for field in ("email", "student_no", "full_name"):
            self.assertIn(field, res.data)

    def test_profile_update_cannot_change_role(self):
        user = User.objects.create_user("me@student.edu", "x-Pass-123", full_name="Me", student_no="5")
        self.client.force_authenticate(user)
        res = self.client.patch("/api/auth/me/", {"full_name": "Me Updated", "role": "admin"}, format="json")
        self.assertEqual(res.status_code, 200)
        user.refresh_from_db()
        self.assertEqual(user.full_name, "Me Updated")
        self.assertEqual(user.role, "student")

    def test_change_password(self):
        user = User.objects.create_user("me@student.edu", "x-Pass-123", full_name="Me", student_no="5")
        self.client.force_authenticate(user)
        bad = self.client.post("/api/auth/change-password/", {
            "current_password": "wrong", "new_password": "N3w-secret-pass", "confirm_password": "N3w-secret-pass"})
        self.assertEqual(bad.status_code, 400)
        ok = self.client.post("/api/auth/change-password/", {
            "current_password": "x-Pass-123", "new_password": "N3w-secret-pass", "confirm_password": "N3w-secret-pass"})
        self.assertEqual(ok.status_code, 200, ok.data)
        user.refresh_from_db()
        self.assertTrue(user.check_password("N3w-secret-pass"))

    def test_admin_reset_password_generates_temp(self):
        admin = User.objects.create_user("a@library.edu", "x-Pass-123", full_name="A", role="admin")
        student = User.objects.create_user("s@student.edu", "x-Pass-123", full_name="S", student_no="7")
        self.client.force_authenticate(admin)
        res = self.client.post(f"/api/admin/users/{student.id}/reset-password/", {})
        self.assertEqual(res.status_code, 200)
        student.refresh_from_db()
        self.assertTrue(student.check_password(res.data["temporary_password"]))
