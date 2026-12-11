import secrets
import string

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import generics, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from reservations.models import Reservation
from reservations.services import cancel_future_bookings_for, upcoming_q

from .permissions import IsAdmin
from .serializers import (
    AdminUserSerializer,
    ChangePasswordSerializer,
    LoginSerializer,
    ProfileSerializer,
    RegisterSerializer,
    ResetPasswordSerializer,
    SetActiveSerializer,
    SetRoleSerializer,
    UserSerializer,
)

User = get_user_model()


def tokens_for(user):
    refresh = RefreshToken.for_user(user)
    return {"refresh": str(refresh), "access": str(refresh.access_token)}


class RegisterView(generics.CreateAPIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    serializer_class = RegisterSerializer
    throttle_scope = "auth"

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(
            {"user": UserSerializer(user).data, **tokens_for(user)},
            status=status.HTTP_201_CREATED,
        )


class LoginView(TokenObtainPairView):
    serializer_class = LoginSerializer
    throttle_scope = "auth"


class MeView(generics.RetrieveUpdateAPIView):
    """GET your profile; PATCH full_name / email / student_no."""

    serializer_class = ProfileSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "patch", "options", "head"]

    def get_object(self):
        return self.request.user


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password"])
        return Response({"detail": "Password changed.", **tokens_for(request.user)})


# ---- admin: users ------------------------------------------------------

def _temp_password(length: int = 12) -> str:
    alphabet = string.ascii_letters + string.digits
    while True:
        pwd = "".join(secrets.choice(alphabet) for _ in range(length))
        if any(c.isdigit() for c in pwd) and any(c.isalpha() for c in pwd):
            return pwd


class AdminUserViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """
    List/search users and manage them.
    Filters: ?q= (name, email, student no), ?role=student|admin, ?active=true|false
    """

    serializer_class = AdminUserSerializer
    permission_classes = [IsAdmin]

    def get_queryset(self):
        now = timezone.localtime()
        qs = User.objects.annotate(
            total_bookings=Count("reservations", filter=Q(reservations__status=Reservation.Status.CONFIRMED)),
            upcoming_count=Count("reservations", filter=upcoming_q(now, prefix="reservations__")),
        ).order_by("role", "full_name")

        params = self.request.query_params
        q = params.get("q", "").strip()
        if q:
            qs = qs.filter(Q(full_name__icontains=q) | Q(email__icontains=q) | Q(student_no__icontains=q))
        role = params.get("role")
        if role in (User.Role.STUDENT, User.Role.ADMIN):
            qs = qs.filter(role=role)
        active = params.get("active")
        if active in ("true", "false"):
            qs = qs.filter(is_active=(active == "true"))
        return qs

    def _refreshed(self, user):
        return self.get_serializer(self.get_queryset().get(pk=user.pk)).data

    def _guard_self(self, user):
        if user.pk == self.request.user.pk:
            raise ValidationError({"detail": "You can't change your own role or status."})

    @action(detail=True, methods=["post"], url_path="set-active")
    def set_active(self, request, pk=None):
        user = self.get_object()
        self._guard_self(user)
        serializer = SetActiveSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        active = serializer.validated_data["is_active"]

        cancelled = 0
        with transaction.atomic():
            user.is_active = active
            user.save(update_fields=["is_active"])
            if not active:
                cancelled = cancel_future_bookings_for(user)

        msg = f"{user.full_name} has been {'activated' if active else 'deactivated'}."
        if cancelled:
            msg += f" {cancelled} upcoming booking{'s' if cancelled != 1 else ''} cancelled."
        return Response({"detail": msg, "cancelled_bookings": cancelled, "user": self._refreshed(user)})

    @action(detail=True, methods=["post"], url_path="set-role")
    def set_role(self, request, pk=None):
        user = self.get_object()
        self._guard_self(user)
        serializer = SetRoleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user.role = serializer.validated_data["role"]
        user.is_staff = user.role == User.Role.ADMIN
        user.save(update_fields=["role", "is_staff"])
        return Response({"detail": f"{user.full_name} is now {user.get_role_display().lower()}.",
                         "user": self._refreshed(user)})

    @action(detail=True, methods=["post"], url_path="reset-password")
    def reset_password(self, request, pk=None):
        user = self.get_object()
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        new_password = serializer.validated_data.get("new_password") or ""
        generated = not new_password
        if generated:
            new_password = _temp_password()
        else:
            try:
                validate_password(new_password, user=user)
            except DjangoValidationError as exc:
                raise ValidationError({"new_password": list(exc.messages)})
        user.set_password(new_password)
        user.save(update_fields=["password"])
        payload = {"detail": f"Password reset for {user.full_name}."}
        if generated:
            payload["temporary_password"] = new_password
        return Response(payload)
