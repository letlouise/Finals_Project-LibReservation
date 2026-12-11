"""
python manage.py seed

Creates (or resets) the sample admin, three students, eight spaces and a set
of reservations dated relative to today. Safe to run again: sample accounts
get their passwords reset and their reservations are rebuilt.
"""
from datetime import time, timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from accounts.models import User
from reservations.models import Reservation
from spaces.models import Space

ADMIN = {"email": "admin@library.edu", "full_name": "Library Admin", "password": "admin123"}

STUDENTS = [
    {"key": "marianne", "email": "marianne@student.edu", "full_name": "Marianne Capuno", "student_no": "2023-10421"},
    {"key": "john", "email": "john@student.edu", "full_name": "John Ancaja", "student_no": "2022-08817"},
    {"key": "kim", "email": "kim@student.edu", "full_name": "Kim Peñaredonda", "student_no": "2024-11563"},
]
STUDENT_PASSWORD = "student123"

# The first six mirror the Week 2 prototype; Seat B2 and Computer Seat C1 complete the set of eight.
SPACES = [
    {"name": "Seat A1", "type": "Seat", "location": "1st Floor - Reading Hall", "capacity": 1},
    {"name": "Seat A2", "type": "Seat", "location": "1st Floor - Reading Hall", "capacity": 1},
    {"name": "Seat B1", "type": "Seat", "location": "2nd Floor - Quiet Zone", "capacity": 1},
    {"name": "Seat B2", "type": "Seat", "location": "2nd Floor - Quiet Zone", "capacity": 1},
    {"name": "Computer Seat C1", "type": "Seat", "location": "1st Floor - E-Library", "capacity": 1},
    {"name": "Study Room 1", "type": "Study Room", "location": "2nd Floor - East Wing", "capacity": 6},
    {"name": "Study Room 2", "type": "Study Room", "location": "2nd Floor - East Wing", "capacity": 8},
    {"name": "Study Room 3", "type": "Study Room", "location": "3rd Floor", "capacity": 4, "status": "Unavailable"},
]

# (student, space, day offset, start, end, purpose, cancelled?)
RESERVATIONS = [
    ("john", "Seat A1", 0, "08:00", "10:00", "Reviewing for Calculus quiz", False),
    ("marianne", "Study Room 1", 0, "13:00", "15:00", "Thesis chapter 2 group work", False),
    ("kim", "Study Room 2", 0, "15:00", "17:00", "Org officers meeting", False),
    ("marianne", "Study Room 1", 1, "09:00", "11:00", "Capstone planning", False),
    ("john", "Study Room 1", 1, "11:00", "13:00", "Group report rehearsal", False),
    ("kim", "Seat A2", 2, "10:00", "12:00", "Self-study", True),
    ("kim", "Computer Seat C1", 3, "14:00", "16:00", "Online exam", False),
    ("john", "Study Room 2", 4, "16:00", "19:00", "Case competition prep", False),
    ("kim", "Seat B1", -2, "10:00", "12:00", "Research paper writing", False),
    ("marianne", "Study Room 2", -5, "15:00", "18:00", "Presentation practice", False),
    ("john", "Computer Seat C1", -1, "08:00", "09:30", "Encoding lab report", True),
    ("marianne", "Seat A1", -9, "13:00", "16:00", "Reading for Philosophy class", False),
    ("john", "Study Room 1", -12, "10:00", "12:00", "Study group", False),
]


def hhmm(value: str) -> time:
    h, m = value.split(":")
    return time(int(h), int(m))


class Command(BaseCommand):
    help = "Load sample accounts, spaces and reservations (dates relative to today)."

    @transaction.atomic
    def handle(self, *args, **options):
        admin, _ = User.objects.update_or_create(
            email=ADMIN["email"],
            defaults={"full_name": ADMIN["full_name"], "role": User.Role.ADMIN,
                      "is_active": True, "is_staff": True, "is_superuser": True, "student_no": None},
        )
        admin.set_password(ADMIN["password"])
        admin.save()

        students = {}
        for data in STUDENTS:
            user, _ = User.objects.update_or_create(
                email=data["email"],
                defaults={"full_name": data["full_name"], "student_no": data["student_no"],
                          "role": User.Role.STUDENT, "is_active": True,
                          "is_staff": False, "is_superuser": False},
            )
            user.set_password(STUDENT_PASSWORD)
            user.save()
            students[data["key"]] = user

        spaces = {}
        for data in SPACES:
            space, _ = Space.objects.update_or_create(
                name=data["name"],
                defaults={"type": data["type"], "location": data["location"],
                          "capacity": data["capacity"], "status": data.get("status", "Available")},
            )
            spaces[space.name] = space

        Reservation.objects.filter(user__in=students.values()).delete()
        today = timezone.localdate()
        now = timezone.now()
        for key, space_name, offset, start, end, purpose, cancelled in RESERVATIONS:
            Reservation.objects.create(
                user=students[key],
                space=spaces[space_name],
                date=today + timedelta(days=offset),
                start_time=hhmm(start),
                end_time=hhmm(end),
                purpose=purpose,
                status=Reservation.Status.CANCELLED if cancelled else Reservation.Status.CONFIRMED,
                cancelled_at=now if cancelled else None,
            )

        self.stdout.write(self.style.SUCCESS(
            f"Seeded {len(spaces)} spaces, {len(students) + 1} accounts and {len(RESERVATIONS)} reservations."
        ))
        self.stdout.write(f"  admin    {ADMIN['email']} / {ADMIN['password']}")
        for data in STUDENTS:
            self.stdout.write(f"  student  {data['email']} / {STUDENT_PASSWORD}")
