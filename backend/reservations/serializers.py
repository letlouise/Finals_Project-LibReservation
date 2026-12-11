from rest_framework import serializers

from spaces.models import Space

from .models import Reservation
from .services import create_reservation


class SpaceBriefSerializer(serializers.ModelSerializer):
    class Meta:
        model = Space
        fields = ["id", "name", "type", "location", "capacity", "status"]


class UserBriefSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    full_name = serializers.CharField()
    email = serializers.EmailField()
    student_no = serializers.CharField(allow_null=True)


class ReservationSerializer(serializers.ModelSerializer):
    space = SpaceBriefSerializer(read_only=True)
    display_status = serializers.CharField(read_only=True)
    can_cancel = serializers.BooleanField(read_only=True)

    class Meta:
        model = Reservation
        fields = [
            "id", "space", "date", "start_time", "end_time", "purpose",
            "status", "display_status", "can_cancel", "created_at", "cancelled_at",
        ]
        read_only_fields = fields


class AdminReservationSerializer(ReservationSerializer):
    user = UserBriefSerializer(read_only=True)
    can_cancel = serializers.SerializerMethodField()

    class Meta(ReservationSerializer.Meta):
        fields = ReservationSerializer.Meta.fields + ["user"]
        read_only_fields = fields

    def get_can_cancel(self, obj) -> bool:
        # Admins may cancel anything that is confirmed and not over yet.
        return obj.display_status == "Confirmed"


class ReservationCreateSerializer(serializers.Serializer):
    space = serializers.IntegerField(min_value=1)
    date = serializers.DateField()
    start_time = serializers.TimeField()
    end_time = serializers.TimeField()
    purpose = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")

    def validate(self, attrs):
        if attrs["end_time"] <= attrs["start_time"]:
            raise serializers.ValidationError({"end_time": "End time must be after the start time."})
        return attrs

    def create(self, validated_data):
        return create_reservation(
            user=self.context["request"].user,
            space_id=validated_data["space"],
            day=validated_data["date"],
            start=validated_data["start_time"].replace(second=0, microsecond=0),
            end=validated_data["end_time"].replace(second=0, microsecond=0),
            purpose=validated_data.get("purpose", ""),
        )
