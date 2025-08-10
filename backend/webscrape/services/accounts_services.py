from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.hashers import make_password
from rest_framework_simplejwt.tokens import RefreshToken

User = get_user_model()


def login_user(username, password):
    user = authenticate(username=username, password=password)
    if user:
        refresh = RefreshToken.for_user(user)
        return {
            "access": str(refresh.access_token),
            "refresh": str(refresh),
        }
    return None


def register_user(data):
    if User.objects.filter(username=data.get('username')).exists():
        return {'error': 'Username already taken'}

    user = User.objects.create(
        username=data.get('username'),
        email=data.get('email'),
        password=make_password(data.get('password')),
        first_name=data.get('first_name', ''),
        last_name=data.get('last_name', ''),
        phone_number=data.get('phone_number', ''),
        role=data.get('role', 'user'),
        is_staff=data.get('is_staff', False),
        is_superuser=data.get('is_superuser', False),
    )
    return {'message': 'User registered successfully'}


def get_user_profile(user):
    return {
        "username": user.username,
        "email": user.email,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "role": getattr(user, "role", None),
        "phone_number": getattr(user, "phone_number", None),
    }
