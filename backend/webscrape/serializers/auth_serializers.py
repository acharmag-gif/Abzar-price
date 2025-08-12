# webscrape/serializers/auth_serializers.py
from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from django.db.models import Q
from rest_framework import serializers

User = get_user_model()

class SignupSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=True, style={"input_type": "password"})

    class Meta:
        model = User
        fields = ["username", "email", "password", "first_name", "last_name", "phone_number"]
        extra_kwargs = {
            "first_name": {"required": False, "allow_blank": True},
            "last_name": {"required": False, "allow_blank": True},
            "phone_number": {"required": False, "allow_blank": True},
        }

    def create(self, validated_data):
        validated_data["password"] = make_password(validated_data["password"])
        return User.objects.create(**validated_data)

class TokenObtainPairSerializer(serializers.Serializer):
    # یکی از این دو فیلد کافی است
    username = serializers.CharField(required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    password = serializers.CharField(required=True, write_only=True, style={"input_type": "password"})

    def validate(self, attrs):
        username = (attrs.get("username") or "").strip()
        email = (attrs.get("email") or "").strip()
        password = attrs.get("password") or ""

        if not username and not email:
            raise serializers.ValidationError({"username": "username یا email لازم است"})

        try:
            user = User.objects.get(Q(username__iexact=username) | Q(email__iexact=email))
        except User.DoesNotExist:
            raise serializers.ValidationError({"detail": "کاربر یافت نشد"})

        if not user.check_password(password):
            raise serializers.ValidationError({"detail": "رمز نامعتبر است"}, code="authentication")

        attrs["user"] = user
        attrs["username"] = user.username  # برای login_user
        attrs["password"] = password
        return attrs

class UserProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "username", "email", "first_name", "last_name", "phone_number", "role"]

class ProtectedResourceSerializer(serializers.Serializer):
    message = serializers.CharField(read_only=True)
