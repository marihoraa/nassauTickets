from flask import Blueprint, g, jsonify, request
from models import User
from services.auth_service import create_access_token, require_auth, verify_password
from services.ticket_service import BusinessError
from services.validation import validate_email


def create_auth_blueprint(name: str = "auth", url_prefix: str = "/api/v1/auth") -> Blueprint:
    bp = Blueprint(name, __name__, url_prefix=url_prefix)

    @bp.post("/login")
    def login():
        data = request.get_json(silent=True) or {}
        try:
            email = validate_email(data.get("email") or "")
        except ValueError:
            raise BusinessError("Informe um e-mail institucional válido.", 400, "INVALID_EMAIL")

        password = data.get("password") or ""
        if not password:
            raise BusinessError("Informe a senha de acesso.", 400, "MISSING_PASSWORD")

        user = User.query.filter(User.email.ilike(email)).first()
        if not user or not user.active or not verify_password(password, user.password_hash):
            raise BusinessError("E-mail ou senha inválidos, ou usuário inativo.", 401, "INVALID_CREDENTIALS")

        token = create_access_token(user)
        return jsonify({"token": token, "user": user.to_dict()})

    @bp.get("/me")
    @require_auth()
    def me():
        return jsonify({"user": g.current_user.to_dict()})

    return bp
