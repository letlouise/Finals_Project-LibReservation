from django.contrib import admin
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from accounts.views import AdminUserViewSet
from reservations.views import (
    AdminReservationViewSet,
    AdminStatsView,
    MyReservationViewSet,
    RulesView,
)
from spaces.views import SpaceViewSet

# Make the trailing slash optional so both /api/spaces/availability and .../availability/ work.
# (DefaultRouter's constructor turns any truthy value into "/", so set it afterwards.)
router = DefaultRouter()
router.trailing_slash = "/?"
router.register("spaces", SpaceViewSet, basename="space")
router.register("reservations", MyReservationViewSet, basename="my-reservation")
router.register("admin/reservations", AdminReservationViewSet, basename="admin-reservation")
router.register("admin/users", AdminUserViewSet, basename="admin-user")

urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("api/auth/", include("accounts.urls")),
    path("api/rules/", RulesView.as_view(), name="rules"),
    path("api/admin/stats/", AdminStatsView.as_view(), name="admin-stats"),
    path("api/", include(router.urls)),
]
