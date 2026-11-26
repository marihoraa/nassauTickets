import base64
import hashlib
import hmac
import json
import time
from functools import wraps
from flask import current_app, g, jsonify, request
from werkzeug.security import check_password_hash, generate_password_hash
from models import User


def hash_password(raw_password: str) -> str:
    return generate_password_hash(raw_password)


def verify_password(raw_password: str, password_hash: str) -> bool:
    return check_password_hash(password_hash, raw_password)


def _b64_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def create_access_token(user: User) -> str:
    payload = {
        "sub": user.id,
        "email": user.email,
        "role": user.role,
        "exp": int(time.time()) + current_app.config["TOKEN_EXPIRATION_SECONDS"],
    }
    encoded = _b64_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = hmac.new(
        current_app.config["SECRET_KEY"].encode("utf-8"),
        encoded.encode("ascii"),
        hashlib.sha256,
    ).digest()
    return f"{encoded}.{_b64_encode(sig)}"


def decode_access_token(token: str) -> dict | None:
    try:
        encoded, sig_b64 = token.split(".", 1)
        expected_sig = hmac.new(
            current_app.config["SECRET_KEY"].encode("utf-8"),
            encoded.encode("ascii"),
            hashlib.sha256,
        ).digest()
        if not hmac.compare_digest(_b64_encode(expected_sig), sig_b64):
            return None
        payload = json.loads(_b64_decode(encoded).decode("utf-8"))
        if payload.get("exp", 0) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def get_current_user_from_request() -> User | None:
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        return None
    token = auth_header.split(" ", 1)[1].strip()
    payload = decode_access_token(token)
    if not payload:
        return None
    user = User.query.get(payload["sub"])
    if not user or not user.active:
        return None
    return user


def require_auth(role: str | None = None):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = get_current_user_from_request()
            if not user:
                return jsonify({"error": "Autenticação obrigatória para Agente Atendente (AA)."}), 401
            if role and user.role != role:
                return jsonify({"error": "Acesso restrito ao perfil Gestor."}), 403
            g.current_user = user
            return fn(*args, **kwargs)
        return wrapper
    return decorator
