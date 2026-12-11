from django.contrib import admin

from .models import Reservation


@admin.register(Reservation)
class ReservationAdmin(admin.ModelAdmin):
    list_display = ["id", "space", "user", "date", "start_time", "end_time", "status"]
    list_filter = ["status", "space__type", "date"]
    search_fields = ["user__full_name", "user__email", "space__name"]
    autocomplete_fields = []
    raw_id_fields = ["user", "space"]
