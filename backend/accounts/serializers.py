from rest_framework import serializers

from .models import User


class MeSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "phone", "email", "name", "stage", "interests", "daily_min", "reminder", "language", "xp", "streak", "is_demo", "date_joined", "on_leaderboards"]
        read_only_fields = ["id", "phone", "email", "xp", "streak", "is_demo", "date_joined"]

    def validate_interests(self, value):
        if not isinstance(value, list) or not all(isinstance(v, str) for v in value):
            raise serializers.ValidationError("Must be a list of names.")
        return value[:12]

    def validate_language(self, value):
        from i18n.models import Language

        if not Language.objects.filter(code=value, is_active=True).exists():
            raise serializers.ValidationError("Unknown language.")
        return value

    def validate_daily_min(self, value):
        if value not in (5, 10, 20, 30):
            raise serializers.ValidationError("Choose 5, 10, 20 or 30.")
        return value
