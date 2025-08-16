# webscrape/serializers/auth_serializers.py
from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from django.core.exceptions import MultipleObjectsReturned
from rest_framework import serializers

User = get_user_model()


class SignupSerializer(serializers.ModelSerializer):
    """
    ثبت‌نام کاربر عادی. روی username/email به شکل case-insensitive
    یکتا بودن را بررسی می‌کند و پسورد را هش می‌کند.
    """
    password = serializers.CharField(
        write_only=True, required=True, style={"input_type": "password"}, min_length=6
    )

    class Meta:
        model = User
        fields = ["username", "email", "password", "first_name", "last_name", "phone_number"]
        extra_kwargs = {
            "first_name": {"required": False, "allow_blank": True},
            "last_name": {"required": False, "allow_blank": True},
            "phone_number": {"required": False, "allow_blank": True},
            "email": {"required": False, "allow_blank": True},
        }

    def validate_username(self, value: str) -> str:
        v = (value or "").strip()
        if not v:
            raise serializers.ValidationError("username الزامی است")
        # یکتایی به صورت case-insensitive
        if User.objects.filter(username__iexact=v).exists():
            raise serializers.ValidationError("این username قبلاً ثبت شده است")
        return v

    def validate_email(self, value: str) -> str:
        v = (value or "").strip()
        if not v:
            return v
        # اگر ایمیل دارید، یکتایی به صورت case-insensitive
        if User.objects.filter(email__iexact=v).exists():
            raise serializers.ValidationError("این ایمیل قبلاً ثبت شده است")
        return v

    def create(self, validated_data):
        validated_data["password"] = make_password(validated_data["password"])
        return User.objects.create(**validated_data)


class TokenObtainPairSerializer(serializers.Serializer):
    """
    برای ورود: یکی از username یا email کافی است + password.
    ابتدا exact روی username امتحان می‌شود؛ اگر نبود، iexact.
    در صورت چند‌گانگی، بهترین رکورد (فعال/ادمین/جدیدتر) انتخاب می‌شود.
    """
    username = serializers.CharField(required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    password = serializers.CharField(
        required=True, write_only=True, style={"input_type": "password"}
    )

    def _select_preferred(self, qs):
        # فعال‌تر/دسترسی بیشتر/جدیدتر را ترجیح بده
        return qs.order_by(
            "-is_active",
            "-is_superuser",
            "-is_staff",
            "-date_joined",
            "id",
        ).first()

    def validate(self, attrs):
        username = (attrs.get("username") or "").strip()
        email = (attrs.get("email") or "").strip()
        password = attrs.get("password") or ""

        if not username and not email:
            raise serializers.ValidationError({"username": "username یا email لازم است"})

        user = None
        try:
            if username:
                try:
                    # اول exact
                    user = User.objects.get(username=username)
                except User.DoesNotExist:
                    # بعد iexact
                    user = User.objects.get(username__iexact=username)
            else:
                user = User.objects.get(email__iexact=email)

        except User.DoesNotExist:
            raise serializers.ValidationError({"detail": "کاربر یافت نشد"})
        except MultipleObjectsReturned:
            # اگر چندتا مورد case-insensitive بود، بهترین را انتخاب کن
            if username:
                user = self._select_preferred(User.objects.filter(username__iexact=username))
            else:
                user = self._select_preferred(User.objects.filter(email__iexact=email))

        if not user:
            raise serializers.ValidationError({"detail": "کاربر یافت نشد"})

        if not user.is_active:
            raise serializers.ValidationError({"detail": "حساب کاربری غیرفعال است"})

        if not user.check_password(password):
            raise serializers.ValidationError({"detail": "رمز نامعتبر است"}, code="authentication")

        # این‌ها برای سرویس login_user لازمند
        attrs["user"] = user
        attrs["username"] = user.username
        attrs["password"] = password
        return attrs


class UserProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "username", "email", "first_name", "last_name", "phone_number", "role"]


class ProtectedResourceSerializer(serializers.Serializer):
    message = serializers.CharField(read_only=True)
