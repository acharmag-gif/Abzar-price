from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated, IsAdminUser
from rest_framework import status
from django.contrib.auth import get_user_model

from ..serializers.auth_serializers import (
    SignupSerializer,
    TokenObtainPairSerializer,
    UserProfileSerializer,
    ProtectedResourceSerializer,
)
from ..services.accounts_services import login_user, register_user, get_user_profile

User = get_user_model()


class SignupView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = SignupSerializer(data=request.data)
        if serializer.is_valid():
            data = serializer.validated_data
            # نقش و دسترسی‌ها را override می‌کنیم تا فقط user ساخته شود
            data["role"] = "user"
            data["is_staff"] = False
            data["is_superuser"] = False
            result = register_user(data)
            if "error" in result:
                return Response(result, status=status.HTTP_400_BAD_REQUEST)
            return Response(result, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class CreateAdminUserView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        data = request.data.copy()
        role = data.get("role")

        if role not in ["admin", "vendor", "user", "superadmin"]:
            return Response(
                {"error": "Invalid role"}, status=status.HTTP_400_BAD_REQUEST
            )

        # از ثبت‌نام معمولی درخواست ساخت user ممنوعه اینجا
        if role == "user":
            return Response(
                {"error": "Use signup API for creating normal users"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        data["role"] = role
        data["is_staff"] = role in ["admin", "superadmin"]
        data["is_superuser"] = role == "superadmin"

        result = register_user(data)
        if "error" in result:
            return Response(result, status=status.HTTP_400_BAD_REQUEST)
        return Response(result, status=status.HTTP_201_CREATED)


class CustomTokenObtainPairView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = TokenObtainPairSerializer(data=request.data)
        if serializer.is_valid():
            username = serializer.validated_data["username"]
            password = serializer.validated_data["password"]
            token_data = login_user(username, password)

            if token_data:
                user = serializer.validated_data["user"]
                return Response(
                    {
                        **token_data,
                        "user": {
                            "username": user.username,
                            "email": user.email,
                            "first_name": user.first_name,
                            "last_name": user.last_name,
                            "role": getattr(user, "role", None),
                        },
                    },
                    status=status.HTTP_200_OK,
                )
            return Response(
                {"detail": "Invalid credentials"}, status=status.HTTP_401_UNAUTHORIZED
            )

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class UserProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        profile_data = get_user_profile(request.user)
        return Response(profile_data, status=status.HTTP_200_OK)


class ProtectedResourceView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        serializer = ProtectedResourceSerializer(
            {
                "message": f"Hello, {request.user.username}! This is a protected resource."
            }
        )
        return Response(serializer.data, status=status.HTTP_200_OK)


class ListUsersView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        users = User.objects.all().values(
            "id", "username", "email", "role", "first_name", "last_name"
        )
        return Response(list(users))
