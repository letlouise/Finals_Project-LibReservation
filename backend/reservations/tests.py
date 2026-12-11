from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import User
from spaces.models import Space

from .models import Reservation


class BookingApiTests(APITestCase):
    def setUp(self):
        self.student = User.objects.create_user("ana@student.edu", "pass-Word-123", full_name="Ana", student_no="1")
        self.other = User.objects.create_user("ben@student.edu", "pass-Word-123", full_name="Ben", student_no="2")
        self.admin = User.objects.create_user("boss@library.edu", "pass-Word-123", full_name="Boss",
                                              role=User.Role.ADMIN)
        self.room = Space.objects.create(name="Room 1", type="Study Room", location="2F", capacity=4)
        self.seat = Space.objects.create(name="Seat 1", type="Seat", location="2F", capacity=1)
        self.closed = Space.objects.create(name="Closed", type="Seat", location="1F", status="Unavailable")
        self.tomorrow = timezone.localdate() + timedelta(days=1)

    def book(self, user, space, day=None, start="09:00", end="11:00"):
        self.client.force_authenticate(user)
        return self.client.post("/api/reservations/", {
            "space": space.id, "date": (day or self.tomorrow).isoformat(),
            "start_time": start, "end_time": end, "purpose": "Study",
        }, format="json")

    # --- happy path / overlap rules ----------------------------------------
    def test_student_can_book(self):
        res = self.book(self.student, self.room)
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data["display_status"], "Confirmed")
        self.assertTrue(res.data["can_cancel"])

    def test_overlap_same_space_rejected_but_back_to_back_allowed(self):
        self.assertEqual(self.book(self.student, self.room).status_code, 201)
        self.assertEqual(self.book(self.other, self.room, start="10:00", end="12:00").status_code, 400)
        self.assertEqual(self.book(self.other, self.room, start="11:00", end="13:00").status_code, 201)
        self.assertEqual(self.book(self.other, self.room, start="08:00", end="09:00").status_code, 201)

    def test_student_cannot_double_book_themselves(self):
        self.assertEqual(self.book(self.student, self.room).status_code, 201)
        res = self.book(self.student, self.seat, start="10:30", end="11:30")
        self.assertEqual(res.status_code, 400)
        self.assertIn("already have", str(res.data))

    def test_cancelled_booking_frees_the_slot(self):
        first = self.book(self.student, self.room).data["id"]
        self.client.post(f"/api/reservations/{first}/cancel/")
        self.assertEqual(self.book(self.other, self.room).status_code, 201)

    # --- window rules --------------------------------------------------------
    def test_time_window_rules(self):
        today = timezone.localdate()
        cases = [
            dict(start="11:00", end="11:00"),                      # end == start
            dict(start="12:00", end="11:00"),                      # end before start
            dict(start="07:30", end="09:00"),                      # before opening
            dict(start="19:00", end="20:30"),                      # after closing
            dict(start="09:00", end="13:30"),                      # longer than 4h
            dict(day=today - timedelta(days=1)),                   # past date
            dict(day=today + timedelta(days=15)),                  # beyond 14 days
        ]
        for case in cases:
            with self.subTest(case=case):
                self.assertEqual(self.book(self.student, self.room, **case).status_code, 400)

    def test_edges_are_allowed(self):
        self.assertEqual(self.book(self.student, self.room, start="08:00", end="12:00").status_code, 201)
        self.assertEqual(self.book(self.student, self.room, start="16:00", end="20:00").status_code, 201)
        far = timezone.localdate() + timedelta(days=14)
        self.assertEqual(self.book(self.student, self.seat, day=far).status_code, 201)

    def test_unavailable_space_cannot_be_booked(self):
        self.assertEqual(self.book(self.student, self.closed).status_code, 400)

    def test_max_three_upcoming(self):
        for start, end in (("08:00", "09:00"), ("09:00", "10:00"), ("10:00", "11:00")):
            self.assertEqual(self.book(self.student, self.room, start=start, end=end).status_code, 201)
        res = self.book(self.student, self.room, start="12:00", end="13:00")
        self.assertEqual(res.status_code, 400)
        self.assertIn("maximum", str(res.data))

    # --- cancel ---------------------------------------------------------------
    def test_cannot_cancel_after_start_or_someone_elses(self):
        past = Reservation.objects.create(user=self.student, space=self.room,
                                          date=timezone.localdate() - timedelta(days=1),
                                          start_time="09:00", end_time="10:00")
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.post(f"/api/reservations/{past.id}/cancel/").status_code, 400)

        theirs = self.book(self.other, self.seat).data["id"]
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.post(f"/api/reservations/{theirs}/cancel/").status_code, 404)

    def test_completed_is_computed(self):
        Reservation.objects.create(user=self.student, space=self.room,
                                   date=timezone.localdate() - timedelta(days=1),
                                   start_time="09:00", end_time="10:00")
        self.client.force_authenticate(self.student)
        res = self.client.get("/api/reservations/?scope=history")
        self.assertEqual(res.data[0]["display_status"], "Completed")
        self.assertEqual(self.client.get("/api/reservations/?scope=upcoming").data, [])

    # --- availability ---------------------------------------------------------
    def test_availability_states(self):
        self.book(self.student, self.room)
        self.client.force_authenticate(self.other)
        res = self.client.get("/api/spaces/availability", {
            "date": self.tomorrow.isoformat(), "start": "10:00", "end": "12:00"})
        self.assertEqual(res.status_code, 200, res.data)
        states = {s["name"]: s for s in res.data["spaces"]}
        self.assertEqual(states["Room 1"]["state"], "Booked")
        self.assertEqual(states["Room 1"]["taken_slots"], [{"start": "09:00", "end": "11:00"}])
        self.assertEqual(states["Seat 1"]["state"], "Available")
        self.assertEqual(states["Closed"]["state"], "Unavailable")

        filtered = self.client.get("/api/spaces/availability/", {
            "date": self.tomorrow.isoformat(), "type": "Study Room", "min_capacity": 3})
        self.assertEqual([s["name"] for s in filtered.data["spaces"]], ["Room 1"])

    # --- permissions ----------------------------------------------------------
    def test_permissions(self):
        self.assertEqual(self.client.get("/api/spaces/").status_code, 401)
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.get("/api/admin/reservations/").status_code, 403)
        self.assertEqual(self.client.get("/api/admin/stats/").status_code, 403)
        self.assertEqual(self.client.post("/api/spaces/", {"name": "X"}).status_code, 403)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.book(self.admin, self.seat).status_code, 201)  # admins may book for themselves

    # --- admin ----------------------------------------------------------------
    def test_admin_space_delete_blocked_with_upcoming(self):
        self.book(self.student, self.room)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.delete(f"/api/spaces/{self.room.id}/").status_code, 409)
        self.assertEqual(self.client.delete(f"/api/spaces/{self.seat.id}/").status_code, 204)

    def test_admin_filters_export_and_cancel(self):
        rid = self.book(self.student, self.room).data["id"]
        self.book(self.other, self.seat)
        self.client.force_authenticate(self.admin)
        res = self.client.get("/api/admin/reservations/", {"student": "ana"})
        self.assertEqual([r["id"] for r in res.data], [rid])
        res = self.client.get("/api/admin/reservations/", {"space": self.seat.id, "status": "Confirmed"})
        self.assertEqual(len(res.data), 1)

        csv_res = self.client.get("/api/admin/reservations/export/")
        self.assertEqual(csv_res.status_code, 200)
        self.assertIn("text/csv", csv_res["Content-Type"])
        self.assertIn("Room 1", csv_res.content.decode("utf-8-sig"))

        self.assertEqual(self.client.post(f"/api/admin/reservations/{rid}/cancel/").status_code, 200)
        self.assertEqual(Reservation.objects.get(pk=rid).status, "Cancelled")

    def test_deactivate_cancels_future_bookings_and_blocks_login(self):
        rid = self.book(self.student, self.room).data["id"]
        self.client.force_authenticate(self.admin)
        res = self.client.post(f"/api/admin/users/{self.student.id}/set-active/", {"is_active": False})
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["cancelled_bookings"], 1)
        self.assertEqual(Reservation.objects.get(pk=rid).status, "Cancelled")

        self.client.force_authenticate(None)
        login = self.client.post("/api/auth/login/", {"email": "ana@student.edu", "password": "pass-Word-123"})
        self.assertEqual(login.status_code, 401)

    def test_admin_cannot_demote_self(self):
        self.client.force_authenticate(self.admin)
        res = self.client.post(f"/api/admin/users/{self.admin.id}/set-role/", {"role": "student"})
        self.assertEqual(res.status_code, 400)

    def test_stats(self):
        self.book(self.student, self.room)
        self.client.force_authenticate(self.admin)
        res = self.client.get("/api/admin/stats/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["upcoming"], 1)
        self.assertEqual(res.data["spaces_open"], 2)
        self.assertEqual(res.data["spaces_total"], 3)
