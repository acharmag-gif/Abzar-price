# webscrape/services/accounts_services.py
from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.hashers import make_password
from rest_framework_simplejwt.tokens import RefreshToken

User = get_user_model()

def login_user(username: str, password: str):
    user = authenticate(username=username, password=password)
    if not user:
        return None
    refresh = RefreshToken.for_user(user)
    return {
        "access": str(refresh.access_token),
        "refresh": str(refresh),
    }

def register_user(data: dict):
    username = (data.get("username") or "").strip()
    if not username:
        return {"error": "username لازم است"}
    if User.objects.filter(username=username).exists():
        return {"error": "Username already taken"}

    user = User.objects.create(
        username=username,
        email=(data.get("email") or "").strip(),
        password=make_password(data.get("password") or ""),
        first_name=data.get("first_name", ""),
        last_name=data.get("last_name", ""),
        phone_number=data.get("phone_number", ""),
        role=data.get("role", "user"),
        is_staff=bool(data.get("is_staff", False)),
        is_superuser=bool(data.get("is_superuser", False)),
    )
    return {"message": "User registered successfully", "id": user.id}

def get_user_profile(user):
    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "role": getattr(user, "role", None),
        "phone_number": getattr(user, "phone_number", None),
    }
