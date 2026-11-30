import re

from rest_framework import serializers

from .models import User


def normalise_phone(value: str) -> str:
    digits = re.sub(r"\D", "", value or "")
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    if not re.fullmatch(r"[6-9]\d{9}", digits):
        raise serializers.ValidationError("Enter a valid 10-digit mobile number.")
    return digits


class OtpRequestSerializer(serializers.Serializer):
    phone = serializers.CharField()

    def validate_phone(self, value):
        return normalise_phone(value)


class OtpVerifySerializer(OtpRequestSerializer):
    code = serializers.RegexField(r"^\d{4}$", error_messages={"invalid": "Enter the 4-digit code."})


class MeSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "phone", "name", "stage", "interests", "daily_min", "reminder", "language", "xp", "streak", "date_joined"]
        read_only_fields = ["id", "phone", "xp", "streak", "date_joined"]

    def validate_interests(self, value):
        if not isinstance(value, list) or not all(isinstance(v, str) for v in value):
            raise serializers.ValidationError("Must be a list of names.")
        return value[:12]

    def validate_daily_min(self, value):
        if value not in (5, 10, 20, 30):
            raise serializers.ValidationError("Choose 5, 10, 20 or 30.")
        return value


class StaffLoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField()
