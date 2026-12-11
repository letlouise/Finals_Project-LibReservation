from collections import defaultdict

from django.db.models import Count, Q
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from accounts.permissions import IsAdmin
from reservations.models import Reservation
from reservations.services import local_now, upcoming_q, validate_window

from .models import Space
from .serializers import AvailabilityQuerySerializer, SpaceSerializer


class SpaceViewSet(viewsets.ModelViewSet):
    """
    Anyone signed in can list spaces and check availability;
    only admins can create, edit, open/close or delete them.
    Filters: ?type=Seat|Study Room  ?status=Available|Unavailable  ?q=
    """

    serializer_class = SpaceSerializer

    def get_permissions(self):
        if self.action in ("list", "retrieve", "availability"):
            return [IsAuthenticated()]
        return [IsAdmin()]

    def get_queryset(self):
        qs = Space.objects.annotate(
            upcoming_count=Count("reservations", filter=upcoming_q(local_now(), prefix="reservations__"))
        )
        params = self.request.query_params
        if params.get("type") in Space.Type.values:
            qs = qs.filter(type=params["type"])
        if params.get("status") in Space.Status.values:
            qs = qs.filter(status=params["status"])
        q = params.get("q", "").strip()
        if q:
            qs = qs.filter(Q(name__icontains=q) | Q(location__icontains=q))
        return qs.order_by("type", "name")

    def destroy(self, request, *args, **kwargs):
        space = self.get_object()
        upcoming = space.reservations.filter(upcoming_q(local_now())).count()
        if upcoming:
            return Response(
                {"detail": (
                    f"{space.name} has {upcoming} upcoming booking{'s' if upcoming != 1 else ''}. "
                    "Close the space instead, or cancel those bookings first."
                )},
                status=status.HTTP_409_CONFLICT,
            )
        space.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=["get"])
    def availability(self, request):
        """
        GET /api/spaces/availability?date=YYYY-MM-DD&start=HH:MM&end=HH:MM&type=&min_capacity=
        Each space gets a state for the requested window and that day's taken slots.
        """
        query = AvailabilityQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        day = query.validated_data["date"]
        start = query.validated_data.get("start")
        end = query.validated_data.get("end")

        spaces = Space.objects.all().order_by("type", "name")
        if query.validated_data.get("type"):
            spaces = spaces.filter(type=query.validated_data["type"])
        if query.validated_data.get("min_capacity"):
            spaces = spaces.filter(capacity__gte=query.validated_data["min_capacity"])
        spaces = list(spaces)

        taken = defaultdict(list)
        bookings = (
            Reservation.objects.filter(date=day, status=Reservation.Status.CONFIRMED,
                                       space_id__in=[s.id for s in spaces])
            .order_by("start_time")
            .values("space_id", "start_time", "end_time")
        )
        for b in bookings:
            taken[b["space_id"]].append((b["start_time"], b["end_time"]))

        results = []
        for space in spaces:
            slots = taken[space.id]
            if not space.is_open:
                state = "Unavailable"
            elif start and any(s < end and e > start for s, e in slots):
                state = "Booked"
            else:
                state = "Available"
            results.append({
                "id": space.id,
                "name": space.name,
                "type": space.type,
                "location": space.location,
                "capacity": space.capacity,
                "status": space.status,
                "state": state,
                "taken_slots": [{"start": s.strftime("%H:%M"), "end": e.strftime("%H:%M")} for s, e in slots],
            })

        return Response({
            "date": day.isoformat(),
            "start": start.strftime("%H:%M") if start else None,
            "end": end.strftime("%H:%M") if end else None,
            # Rule problems with the window itself (past time, too long...), shown as a hint in the UI.
            "window_errors": validate_window(day, start, end) if start else [],
            "counts": {
                state: sum(1 for r in results if r["state"] == state)
                for state in ("Available", "Booked", "Unavailable")
            },
            "spaces": results,
        })
