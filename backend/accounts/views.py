from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from security.views import revoke_all

from .serializers import MeSerializer


class MeView(APIView):
    def get(self, request):
        return Response(MeSerializer(request.user).data)

    def patch(self, request):
        s = MeSerializer(request.user, data=request.data, partial=True)
        s.is_valid(raise_exception=True)
        s.save()
        return Response(s.data)

    def delete(self, request):
        revoke_all(request.user)
        request.user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
