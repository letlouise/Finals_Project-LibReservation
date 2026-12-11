from rest_framework import serializers

from .models import Space


class SpaceSerializer(serializers.ModelSerializer):
    upcoming_count = serializers.IntegerField(read_only=True, required=False)

    class Meta:
        model = Space
        fields = ["id", "name", "type", "location", "capacity", "status",
                  "created_at", "updated_at", "upcoming_count"]
        read_only_fields = ["id", "created_at", "updated_at", "upcoming_count"]

    def validate_name(self, value):
        value = value.strip()
        qs = Space.objects.filter(name__iexact=value)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("A space with this name already exists.")
        return value

    def validate_location(self, value):
        return value.strip()


class AvailabilityQuerySerializer(serializers.Serializer):
    date = serializers.DateField()
    start = serializers.TimeField(required=False)
    end = serializers.TimeField(required=False)
    type = serializers.ChoiceField(choices=Space.Type.choices, required=False)
    min_capacity = serializers.IntegerField(required=False, min_value=1)

    def validate(self, attrs):
        start, end = attrs.get("start"), attrs.get("end")
        if (start is None) != (end is None):
            raise serializers.ValidationError("Give both a start and an end time, or neither.")
        if start is not None and end <= start:
            raise serializers.ValidationError({"end": "End time must be after the start time."})
        return attrs
