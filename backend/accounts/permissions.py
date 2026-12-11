from rest_framework.permissions import BasePermission


class IsAdmin(BasePermission):
    """Signed-in user with the admin role."""

    message = "Only library administrators can do this."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and getattr(user, "role", None) == "admin")


class IsStudent(BasePermission):
    """Signed-in user with the student role."""

    message = "Only student accounts can make reservations."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and getattr(user, "role", None) == "student")
