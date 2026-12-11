from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class Space(models.Model):
    class Type(models.TextChoices):
        SEAT = "Seat", "Seat"
        STUDY_ROOM = "Study Room", "Study Room"

    class Status(models.TextChoices):
        AVAILABLE = "Available", "Available"
        UNAVAILABLE = "Unavailable", "Unavailable"

    name = models.CharField(max_length=100, unique=True)
    type = models.CharField(max_length=20, choices=Type.choices)
    location = models.CharField(max_length=150)
    capacity = models.PositiveSmallIntegerField(
        default=1, validators=[MinValueValidator(1), MaxValueValidator(100)]
    )
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.AVAILABLE)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["type", "name"]
        indexes = [models.Index(fields=["type", "status"])]

    def __str__(self):
        return self.name

    @property
    def is_open(self) -> bool:
        return self.status == self.Status.AVAILABLE
