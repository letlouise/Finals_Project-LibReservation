from django.contrib import admin

from .models import Space


@admin.register(Space)
class SpaceAdmin(admin.ModelAdmin):
    list_display = ["name", "type", "location", "capacity", "status"]
    list_filter = ["type", "status"]
    search_fields = ["name", "location"]
