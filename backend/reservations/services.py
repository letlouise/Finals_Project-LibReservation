"""
Booking rules live here so every entry point (API, admin actions, seed,
tests) enforces them the same way. Limits come from settings.LIBRESERVE.
"""
from datetime import date as date_cls
from datetime import datetime, time, timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from spaces.models import Space

from .models import Reservation

CONFIRMED = Reservation.Status.CONFIRMED
CANCELLED = Reservation.Status.CANCELLED


# ---- settings helpers --------------------------------------------------

def rule(name: str):
    return settings.LIBRESERVE[name]


def parse_hhmm(value: str) -> time:
    return datetime.strptime(value, "%H:%M").time()


def open_time() -> time:
    return parse_hhmm(rule("OPEN_TIME"))


def close_time() -> time:
    return parse_hhmm(rule("CLOSE_TIME"))


def fmt_time(value: time) -> str:
    """09:30 -> '9:30 AM'."""
    return datetime.combine(date_cls.today(), value).strftime("%I:%M %p").lstrip("0")


def local_now() -> datetime:
    return timezone.localtime()


def public_rules() -> dict:
    return {
        "open_time": rule("OPEN_TIME"),
        "close_time": rule("CLOSE_TIME"),
        "slot_minutes": rule("SLOT_MINUTES"),
        "max_booking_hours": rule("MAX_BOOKING_HOURS"),
        "max_days_ahead": rule("MAX_DAYS_AHEAD"),
        "max_upcoming_per_student": rule("MAX_UPCOMING_PER_STUDENT"),
        "timezone": settings.TIME_ZONE,
        "today": local_now().date().isoformat(),
    }


# ---- query helpers -----------------------------------------------------

def upcoming_q(now: datetime, prefix: str = "") -> Q:
    """Confirmed bookings that have not ended yet (includes ones in progress)."""
    today, now_t = now.date(), now.time().replace(microsecond=0)
    p = prefix
    return Q(**{f"{p}status": CONFIRMED}) & (
        Q(**{f"{p}date__gt": today}) | Q(**{f"{p}date": today, f"{p}end_time__gt": now_t})
    )


def not_started_q(now: datetime) -> Q:
    """Confirmed bookings that have not started yet."""
    today, now_t = now.date(), now.time().replace(microsecond=0)
    return Q(status=CONFIRMED) & (Q(date__gt=today) | Q(date=today, start_time__gt=now_t))


def overlap_q(day, start: time, end: time) -> Q:
    """Confirmed bookings on `day` that overlap [start, end). Touching ends don't overlap."""
    return Q(status=CONFIRMED, date=day, start_time__lt=end, end_time__gt=start)


# ---- validation --------------------------------------------------------

def validate_window(day, start: time, end: time, now: datetime | None = None) -> list[str]:
    """Return a list of rule violations for a requested time window (empty = OK)."""
    now = now or local_now()
    errors: list[str] = []
    today = now.date()
    opens, closes = open_time(), close_time()

    if end <= start:
        errors.append("End time must be after the start time.")
    if start < opens or end > closes:
        errors.append(f"Bookings must fall within library hours ({fmt_time(opens)} – {fmt_time(closes)}).")
    if end > start:
        minutes = (datetime.combine(today, end) - datetime.combine(today, start)).seconds // 60
        max_hours = rule("MAX_BOOKING_HOURS")
        if minutes > max_hours * 60:
            errors.append(f"A booking can be at most {max_hours} hours long.")

    max_days = rule("MAX_DAYS_AHEAD")
    if day < today:
        errors.append("You can't book a date in the past.")
    elif day > today + timedelta(days=max_days):
        errors.append(f"You can book at most {max_days} days ahead.")
    elif day == today and start <= now.time():
        errors.append("That start time has already passed. Pick a later time.")

    return errors


# ---- actions -----------------------------------------------------------

def create_reservation(*, user, space_id: int, day, start: time, end: time,
                       purpose: str = "", now: datetime | None = None) -> Reservation:
    now = now or local_now()
    errors = validate_window(day, start, end, now)
    if errors:
        raise ValidationError({"detail": errors[0], "errors": errors})

    User = get_user_model()
    with transaction.atomic():
        # Lock the space row so two people can't grab the same slot at once,
        # and the student row so one student's parallel requests queue up too.
        try:
            space = Space.objects.select_for_update().get(pk=space_id)
        except Space.DoesNotExist:
            raise ValidationError({"detail": "That space does not exist."})
        User.objects.select_for_update().filter(pk=user.pk).first()

        if not space.is_open:
            raise ValidationError({"detail": f"{space.name} is currently unavailable for booking."})

        clash = Reservation.objects.filter(overlap_q(day, start, end), space=space).first()
        if clash:
            raise ValidationError({"detail": (
                f"{space.name} is already booked from {fmt_time(clash.start_time)} "
                f"to {fmt_time(clash.end_time)}. Pick another time or space."
            )})

        mine = Reservation.objects.filter(overlap_q(day, start, end), user=user).select_related("space").first()
        if mine:
            raise ValidationError({"detail": (
                f"You already have {mine.space.name} booked from {fmt_time(mine.start_time)} "
                f"to {fmt_time(mine.end_time)} that day."
            )})

        limit = rule("MAX_UPCOMING_PER_STUDENT")
        if Reservation.objects.filter(upcoming_q(now), user=user).count() >= limit:
            raise ValidationError({"detail": (
                f"You already have {limit} upcoming bookings, the maximum. "
                "Cancel one or wait until one is over to book again."
            )})

        return Reservation.objects.create(
            user=user, space=space, date=day, start_time=start, end_time=end,
            purpose=(purpose or "").strip(), status=CONFIRMED,
        )


def cancel_reservation(reservation: Reservation, *, by_admin: bool = False) -> Reservation:
    with transaction.atomic():
        res = Reservation.objects.select_for_update().get(pk=reservation.pk)
        if res.status == CANCELLED:
            raise ValidationError({"detail": "This booking is already cancelled."})
        now = timezone.now()
        if by_admin:
            if res.end_dt <= now:
                raise ValidationError({"detail": "This booking is already completed and can't be cancelled."})
        elif res.start_dt <= now:
            raise ValidationError({"detail": "Bookings can only be cancelled before they start."})
        res.status = CANCELLED
        res.cancelled_at = now
        res.save(update_fields=["status", "cancelled_at"])
        return res


def cancel_future_bookings_for(user) -> int:
    """Cancel a user's confirmed bookings that haven't started (used on deactivation)."""
    return Reservation.objects.filter(not_started_q(local_now()), user=user).update(
        status=CANCELLED, cancelled_at=timezone.now()
    )
