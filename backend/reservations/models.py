from datetime import datetime

from django.conf import settings
from django.db import models
from django.db.models import F, Q
from django.utils import timezone


class Reservation(models.Model):
    class Status(models.TextChoices):
        CONFIRMED = "Confirmed", "Confirmed"
        CANCELLED = "Cancelled", "Cancelled"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="reservations")
    space = models.ForeignKey("spaces.Space", on_delete=models.CASCADE, related_name="reservations")
    date = models.DateField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    purpose = models.CharField(max_length=255, blank=True, default="")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.CONFIRMED)
    created_at = models.DateTimeField(auto_now_add=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["date", "start_time"]
        indexes = [
            models.Index(fields=["space", "date", "status"]),
            models.Index(fields=["user", "date", "status"]),
        ]
        constraints = [
            models.CheckConstraint(condition=Q(end_time__gt=F("start_time")), name="reservation_end_after_start"),
        ]

    def __str__(self):
        return f"{self.space} on {self.date} {self.start_time:%H:%M}-{self.end_time:%H:%M}"

    # --- derived values ---------------------------------------------------
    @property
    def start_dt(self) -> datetime:
        return timezone.make_aware(datetime.combine(self.date, self.start_time))

    @property
    def end_dt(self) -> datetime:
        return timezone.make_aware(datetime.combine(self.date, self.end_time))

    @property
    def display_status(self) -> str:
        """Confirmed, Completed (confirmed and already over) or Cancelled."""
        if self.status == self.Status.CANCELLED:
            return "Cancelled"
        if self.end_dt <= timezone.now():
            return "Completed"
        return "Confirmed"

    @property
    def can_cancel(self) -> bool:
        """Students may cancel a confirmed booking until it starts."""
        return self.status == self.Status.CONFIRMED and self.start_dt > timezone.now()
