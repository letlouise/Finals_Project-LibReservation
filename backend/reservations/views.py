import csv
from datetime import date as date_cls
from datetime import timedelta

from django.db.models import Count, Q
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from accounts.permissions import IsAdmin
from spaces.models import Space

from .models import Reservation
from .serializers import (
    AdminReservationSerializer,
    ReservationCreateSerializer,
    ReservationSerializer,
)
from .services import (
    CANCELLED,
    CONFIRMED,
    cancel_reservation,
    local_now,
    public_rules,
    upcoming_q,
)


class RulesView(APIView):
    """Booking rules for the UI (library hours, limits, server 'today')."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        return Response(public_rules())


# ---- student -----------------------------------------------------------

class MyReservationViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin,
                           mixins.CreateModelMixin, viewsets.GenericViewSet):
    """
    The signed-in user's own bookings (students, and admins booking for themselves
    as in the Week 2 prototype). Same rules apply to everyone.
    GET ?scope=upcoming (default) | history | all
    """

    permission_classes = [IsAuthenticated]
    serializer_class = ReservationSerializer

    def get_queryset(self):
        qs = Reservation.objects.filter(user=self.request.user).select_related("space")
        if self.action != "list":
            return qs
        now = local_now()
        scope = self.request.query_params.get("scope", "upcoming")
        if scope == "upcoming":
            return qs.filter(upcoming_q(now)).order_by("date", "start_time")
        if scope == "history":
            return qs.exclude(upcoming_q(now)).order_by("-date", "-start_time")
        return qs.order_by("-date", "-start_time")

    def create(self, request, *args, **kwargs):
        serializer = ReservationCreateSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        reservation = serializer.save()
        return Response(ReservationSerializer(reservation).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        reservation = cancel_reservation(self.get_object(), by_admin=False)
        return Response(ReservationSerializer(reservation).data)


# ---- admin -------------------------------------------------------------

def _parse_date(value: str, field: str):
    try:
        return date_cls.fromisoformat(value)
    except ValueError:
        raise ValidationError({field: "Use the YYYY-MM-DD format."})


def filter_admin_reservations(params):
    """Shared by the list and the CSV export."""
    now = local_now()
    today, now_t = now.date(), now.time().replace(microsecond=0)
    qs = Reservation.objects.select_related("space", "user")

    student = params.get("student", "").strip()
    if student:
        qs = qs.filter(Q(user__full_name__icontains=student) | Q(user__email__icontains=student)
                       | Q(user__student_no__icontains=student))
    user_id = params.get("user")
    if user_id and user_id.isdigit():
        qs = qs.filter(user_id=int(user_id))
    space = params.get("space")
    if space and space.isdigit():
        qs = qs.filter(space_id=int(space))
    space_type = params.get("type")
    if space_type in Space.Type.values:
        qs = qs.filter(space__type=space_type)

    ended = Q(date__lt=today) | Q(date=today, end_time__lte=now_t)
    status_param = params.get("status")
    if status_param == "Confirmed":
        qs = qs.filter(upcoming_q(now))
    elif status_param == "Completed":
        qs = qs.filter(ended, status=CONFIRMED)
    elif status_param == "Cancelled":
        qs = qs.filter(status=CANCELLED)

    date_from, date_to = params.get("date_from"), params.get("date_to")
    if date_from:
        qs = qs.filter(date__gte=_parse_date(date_from, "date_from"))
    if date_to:
        qs = qs.filter(date__lte=_parse_date(date_to, "date_to"))

    return qs.order_by("-date", "-start_time", "-id")


def _csv_safe(value) -> str:
    """Neutralise spreadsheet formula injection."""
    text = "" if value is None else str(value)
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


class AdminReservationViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """
    All reservations. Filters: ?student= ?user= ?space= ?type= ?status=Confirmed|Completed|Cancelled
    ?date_from=YYYY-MM-DD ?date_to=YYYY-MM-DD
    """

    permission_classes = [IsAdmin]
    serializer_class = AdminReservationSerializer

    def get_queryset(self):
        if self.action == "list":
            return filter_admin_reservations(self.request.query_params)
        return Reservation.objects.select_related("space", "user")

    @action(detail=False, methods=["get"])
    def export(self, request):
        rows = filter_admin_reservations(request.query_params)
        stamp = local_now().strftime("%Y%m%d-%H%M")
        response = HttpResponse(content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="libreserve-reservations-{stamp}.csv"'
        response.write("﻿")  # BOM so Excel opens UTF-8 correctly
        writer = csv.writer(response)
        writer.writerow(["ID", "Date", "Start", "End", "Space", "Type", "Location", "Student",
                         "Student No", "Email", "Purpose", "Status", "Booked At", "Cancelled At"])
        for r in rows:
            writer.writerow([_csv_safe(v) for v in (
                r.id, r.date.isoformat(), r.start_time.strftime("%H:%M"), r.end_time.strftime("%H:%M"),
                r.space.name, r.space.type, r.space.location, r.user.full_name,
                r.user.student_no or "", r.user.email, r.purpose, r.display_status,
                timezone.localtime(r.created_at).strftime("%Y-%m-%d %H:%M"),
                timezone.localtime(r.cancelled_at).strftime("%Y-%m-%d %H:%M") if r.cancelled_at else "",
            )])
        return response

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        reservation = cancel_reservation(self.get_object(), by_admin=True)
        reservation = Reservation.objects.select_related("space", "user").get(pk=reservation.pk)
        return Response(AdminReservationSerializer(reservation).data)


class AdminStatsView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        now = local_now()
        today, now_t = now.date(), now.time().replace(microsecond=0)
        confirmed_today = Reservation.objects.filter(date=today, status=CONFIRMED)

        in_use = confirmed_today.filter(start_time__lte=now_t, end_time__gt=now_t)

        since = today - timedelta(days=30)
        most_booked = (
            Space.objects.annotate(
                bookings=Count("reservations", filter=Q(
                    reservations__status=CONFIRMED,
                    reservations__date__gte=since,
                    reservations__date__lte=today,
                ))
            )
            .filter(bookings__gt=0)
            .order_by("-bookings", "name")[:5]
        )

        schedule = []
        for r in confirmed_today.select_related("space", "user").order_by("start_time", "space__name"):
            if r.end_time <= now_t:
                state = "Completed"
            elif r.start_time <= now_t:
                state = "In progress"
            else:
                state = "Upcoming"
            schedule.append({
                "id": r.id,
                "start_time": r.start_time.strftime("%H:%M"),
                "end_time": r.end_time.strftime("%H:%M"),
                "space": {"id": r.space_id, "name": r.space.name, "type": r.space.type},
                "student": {"id": r.user_id, "full_name": r.user.full_name, "student_no": r.user.student_no},
                "purpose": r.purpose,
                "state": state,
            })

        return Response({
            "generated_at": now.isoformat(),
            "bookings_today": confirmed_today.count(),
            "upcoming": Reservation.objects.filter(upcoming_q(now)).count(),
            "spaces_open": Space.objects.filter(status=Space.Status.AVAILABLE).count(),
            "spaces_total": Space.objects.count(),
            "in_use_now": in_use.values("space_id").distinct().count(),
            "active_students": User.objects.filter(role=User.Role.STUDENT, is_active=True).count(),
            "most_booked": [
                {"id": s.id, "name": s.name, "type": s.type, "bookings": s.bookings} for s in most_booked
            ],
            "most_booked_since": since.isoformat(),
            "today_schedule": schedule,
        })
