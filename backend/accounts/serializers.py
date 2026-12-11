from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            "id", "email", "full_name", "student_no", "role",
            "is_active", "date_joined", "last_login",
        ]
        read_only_fields = fields


def _check_unique_email(value, instance=None):
    value = value.strip().lower()
    qs = User.objects.filter(email__iexact=value)
    if instance is not None:
        qs = qs.exclude(pk=instance.pk)
    if qs.exists():
        raise serializers.ValidationError("An account with this email already exists.")
    return value


def _check_unique_student_no(value, instance=None):
    value = (value or "").strip()
    if not value:
        return None
    qs = User.objects.filter(student_no__iexact=value)
    if instance is not None:
        qs = qs.exclude(pk=instance.pk)
    if qs.exists():
        raise serializers.ValidationError("This student number is already registered.")
    return value


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    confirm_password = serializers.CharField(write_only=True, trim_whitespace=False)
    student_no = serializers.CharField(max_length=30)

    class Meta:
        model = User
        fields = ["email", "full_name", "student_no", "password", "confirm_password"]

    def validate_email(self, value):
        return _check_unique_email(value)

    def validate_student_no(self, value):
        value = _check_unique_student_no(value)
        if not value:
            raise serializers.ValidationError("Student number is required.")
        return value

    def validate_full_name(self, value):
        value = value.strip()
        if len(value) < 2:
            raise serializers.ValidationError("Please enter your full name.")
        return value

    def validate(self, attrs):
        if attrs["password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
        candidate = User(email=attrs["email"], full_name=attrs["full_name"])
        try:
            validate_password(attrs["password"], user=candidate)
        except Exception as exc:  # django.core.exceptions.ValidationError
            raise serializers.ValidationError({"password": list(exc.messages)})
        return attrs

    def create(self, validated_data):
        validated_data.pop("confirm_password")
        password = validated_data.pop("password")
        return User.objects.create_user(password=password, role=User.Role.STUDENT, **validated_data)


class ProfileSerializer(serializers.ModelSerializer):
    """What a signed-in user may change about themselves."""

    class Meta:
        model = User
        fields = ["id", "email", "full_name", "student_no", "role", "is_active", "date_joined"]
        read_only_fields = ["id", "role", "is_active", "date_joined"]

    def validate_email(self, value):
        return _check_unique_email(value, self.instance)

    def validate_student_no(self, value):
        value = _check_unique_student_no(value, self.instance)
        if not value and self.instance and self.instance.role == User.Role.STUDENT:
            raise serializers.ValidationError("Student number is required.")
        return value

    def validate_full_name(self, value):
        value = value.strip()
        if len(value) < 2:
            raise serializers.ValidationError("Please enter your full name.")
        return value


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(trim_whitespace=False)
    new_password = serializers.CharField(trim_whitespace=False)
    confirm_password = serializers.CharField(trim_whitespace=False)

    def validate_current_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Your current password is incorrect.")
        return value

    def validate(self, attrs):
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
        if attrs["new_password"] == attrs["current_password"]:
            raise serializers.ValidationError({"new_password": "Choose a password different from your current one."})
        try:
            validate_password(attrs["new_password"], user=self.context["request"].user)
        except Exception as exc:
            raise serializers.ValidationError({"new_password": list(exc.messages)})
        return attrs


class LoginSerializer(TokenObtainPairSerializer):
    """JWT login that also returns the user, with a friendlier error."""

    default_error_messages = {
        "no_active_account": "Incorrect email or password, or the account has been deactivated.",
    }

    def validate(self, attrs):
        attrs[self.username_field] = attrs.get(self.username_field, "").strip().lower()
        data = super().validate(attrs)
        data["user"] = UserSerializer(self.user).data
        return data


# ---- admin -------------------------------------------------------------

class AdminUserSerializer(UserSerializer):
    upcoming_count = serializers.IntegerField(read_only=True, default=0)
    total_bookings = serializers.IntegerField(read_only=True, default=0)

    class Meta(UserSerializer.Meta):
        fields = UserSerializer.Meta.fields + ["upcoming_count", "total_bookings"]
        read_only_fields = fields


class SetActiveSerializer(serializers.Serializer):
    is_active = serializers.BooleanField()


class SetRoleSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=User.Role.choices)


class ResetPasswordSerializer(serializers.Serializer):
    # Optional: when left blank a random temporary password is generated.
    new_password = serializers.CharField(required=False, allow_blank=True, trim_whitespace=False)
