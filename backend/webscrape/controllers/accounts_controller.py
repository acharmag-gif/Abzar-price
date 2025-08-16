# webscrape/controllers/accounts_controller.py
from django.contrib.auth import get_user_model
from django.conf import settings
from rest_framework import status, parsers
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import AllowAny, IsAuthenticated, IsAdminUser
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenRefreshView
from rest_framework_simplejwt.serializers import TokenRefreshSerializer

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
    parser_classes = [parsers.JSONParser, parsers.FormParser, parsers.MultiPartParser]

    def post(self, request):
        ser = SignupSerializer(data=request.data)
        if not ser.is_valid():
            return Response(ser.errors, status=status.HTTP_400_BAD_REQUEST)

        data = ser.validated_data
        data["role"] = "user"
        data["is_staff"] = False
        data["is_superuser"] = False

        result = register_user(data)
        if "error" in result:
            return Response(result, status=status.HTTP_400_BAD_REQUEST)
        return Response(result, status=status.HTTP_201_CREATED)


class CreateAdminUserView(APIView):
    permission_classes = [AllowAny]
    parser_classes = [parsers.JSONParser, parsers.FormParser, parsers.MultiPartParser]

    def post(self, request):
        data = request.data.copy()
        role = (data.get("role") or "").strip()
        if role not in ["admin", "vendor", "user", "superadmin"]:
            return Response({"error": "Invalid role"}, status=status.HTTP_400_BAD_REQUEST)
        if role == "user":
            return Response(
                {"error": "Use signup API for creating normal users"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        data["is_staff"] = role in ["admin", "superadmin"]
        data["is_superuser"] = role == "superadmin"
        data["role"] = role

        result = register_user(data)
        if "error" in result:
            return Response(result, status=status.HTTP_400_BAD_REQUEST)
        return Response(result, status=status.HTTP_201_CREATED)


class CustomTokenObtainPairView(APIView):
    permission_classes = [AllowAny]
    # مهم: هر سه پارسر را فعال کن تا JSON/FORM/Multipart همه پشتیبانی شوند
    parser_classes = [parsers.JSONParser, parsers.FormParser, parsers.MultiPartParser]

    def post(self, request):
        # دیباگ: ببین چه کلیدهایی رسیدند
        if getattr(settings, "DEBUG", True):
            try:
                print("LOGIN payload keys ->", list(request.data.keys()))
            except Exception:
                pass

        # فallback برای نام‌های اشتباه یا متفاوت پسورد
        data = request.data.copy()
        if "password" not in data:
            for alt in ("pass", "password1", "pwd"):
                if alt in data and data.get(alt):
                    data["password"] = data[alt]
                    break

        ser = TokenObtainPairSerializer(data=data)
        if not ser.is_valid():
            # خروجی خطا را یک‌دست کن تا فرانت راحت‌تر هندل کند
            return Response(ser.errors, status=status.HTTP_400_BAD_REQUEST)

        username = ser.validated_data["username"]
        password = ser.validated_data["password"]

        token_data = login_user(username, password)
        if not token_data:
            return Response({"detail": "Invalid credentials"}, status=status.HTTP_401_UNAUTHORIZED)

        user = ser.validated_data["user"]
        return Response(
            {
                **token_data,
                "user": {
                    "id": user.id,
                    "username": user.username,
                    "email": user.email,
                    "first_name": user.first_name,
                    "last_name": user.last_name,
                    "role": getattr(user, "role", None),
                    "phone_number": getattr(user, "phone_number", None),
                },
            },
            status=status.HTTP_200_OK,
        )


class SafeTokenRefreshSerializer(TokenRefreshSerializer):
    def validate(self, attrs):
        try:
            return super().validate(attrs)
        except get_user_model().DoesNotExist:
            raise AuthenticationFailed("توکن نامعتبر شده، دوباره وارد شو")
        except Exception:
            raise AuthenticationFailed("توکن نامعتبر است")


class SafeTokenRefreshView(TokenRefreshView):
    permission_classes = [AllowAny]
    serializer_class = SafeTokenRefreshSerializer


class UserProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        data = get_user_profile(request.user)
        return Response(data, status=status.HTTP_200_OK)


class ProtectedResourceView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        ser = ProtectedResourceSerializer(
            {"message": f"Hello, {request.user.username}! This is a protected resource."}
        )
        return Response(ser.data, status=status.HTTP_200_OK)


class ListUsersView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        users = User.objects.all().values(
            "id", "username", "email", "role", "first_name", "last_name", "phone_number"
        )
        return Response(list(users), status=status.HTTP_200_OK)
