from rest_framework import serializers
from rest_framework.generics import ListAPIView
from rest_framework.permissions import AllowAny

from .models import Language


class LanguageOut(serializers.ModelSerializer):
    default = serializers.BooleanField(source="is_default", read_only=True)

    class Meta:
        model = Language
        fields = ["code", "name", "native_name", "default"]


class LanguageList(ListAPIView):
    """Languages a learner can pick in the app."""

    permission_classes = [AllowAny]
    serializer_class = LanguageOut
    queryset = Language.objects.filter(is_active=True)
