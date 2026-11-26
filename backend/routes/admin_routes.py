import uuid
from flask import Blueprint, current_app, jsonify, request
from sqlalchemy import func
from models import CallEvent, Desk, Ticket, User, db
from scripts.backup import run_backup
from seed import seed_database
from services.auth_service import hash_password, require_auth
from services.ticket_service import (
    BusinessError,
    discard_remaining_queue,
    get_shift_status,
    set_setting,
)
from services.validation import validate_email, validate_name, validate_password


def create_admin_blueprint(name: str = "admin", url_prefix: str = "/api/v1") -> Blueprint:
    bp = Blueprint(name, __name__, url_prefix=url_prefix)

    @bp.get("/users")
    @require_auth(role="GESTOR")
    def list_users():
        users = User.query.order_by(User.role.desc(), User.name.asc()).all()
        return jsonify({"users": [u.to_dict() for u in users]})

    @bp.post("/users")
    @require_auth(role="GESTOR")
    def create_user():
        data = request.get_json(silent=True) or {}
        try:
            name = validate_name(data.get("name") or "")
            email = validate_email(data.get("email") or "")
            password = validate_password(data.get("password") or "atendente123")
        except ValueError as exc:
            raise BusinessError(str(exc), 400, "VALIDATION_ERROR")

        if User.query.filter(User.email.ilike(email)).first():
            raise BusinessError("Já existe um atendente cadastrado com este e-mail.", 409, "EMAIL_EXISTS")

        # Regra: apenas um único AA possui perfil adicional de GESTOR
        user = User(
            id=f"usr-aa-{uuid.uuid4().hex[:8]}",
            name=name,
            email=email,
            password_hash=hash_password(password),
            role="ATENDENTE",
            active=True,
        )
        db.session.add(user)
        db.session.commit()
        return jsonify({"user": user.to_dict()}), 201

    @bp.patch("/users/<user_id>/toggle")
    @require_auth(role="GESTOR")
    def toggle_user(user_id):
        user = User.query.get(user_id)
        if not user:
            raise BusinessError("Usuário não encontrado.", 404, "USER_NOT_FOUND")
        if user.role == "GESTOR":
            raise BusinessError("O perfil único de Gestor não pode ser desativado.", 400, "PROTECTED_ROLE")

        user.active = not user.active
        db.session.commit()
        return jsonify({"user": user.to_dict()})

    @bp.get("/desks")
    def list_desks():
        desks = Desk.query.order_by(Desk.number.asc()).all()
        return jsonify({"desks": [d.to_dict() for d in desks]})

    @bp.post("/desks")
    @require_auth(role="GESTOR")
    def create_desk():
        max_num = db.session.query(func.max(Desk.number)).scalar() or 0
        next_num = max_num + 1
        desk = Desk(number=next_num, label=f"Guichê {next_num:02d}", active=True)
        db.session.add(desk)
        db.session.commit()
        return jsonify({"desk": desk.to_dict()}), 201

    @bp.patch("/desks/<int:desk_number>/toggle")
    @require_auth(role="GESTOR")
    def toggle_desk(desk_number):
        desk = Desk.query.get(desk_number)
        if not desk:
            raise BusinessError("Guichê não encontrado.", 404, "DESK_NOT_FOUND")
        desk.active = not desk.active
        db.session.commit()
        return jsonify({"desk": desk.to_dict()})

    @bp.get("/settings/shift")
    def get_shift():
        return jsonify(get_shift_status(auto_discard_if_closed=True))

    @bp.patch("/settings/shift")
    @require_auth(role="GESTOR")
    def update_shift():
        data = request.get_json(silent=True) or {}
        mode = data.get("shiftMode")
        if mode not in ("simulated_open", "real", "simulated_closed"):
            raise BusinessError("Modo de expediente inválido.", 400, "INVALID_SHIFT_MODE")

        discarded_count = 0
        if mode == "simulated_closed":
            discarded_count = discard_remaining_queue()

        set_setting("shift_mode", mode)
        db.session.commit()
        status = get_shift_status()
        status["discardedCount"] = discarded_count
        return jsonify(status)

    @bp.patch("/settings/outage")
    @require_auth(role="GESTOR")
    def update_outage():
        data = request.get_json(silent=True) or {}
        simulate = bool(data.get("simulateOutage", False))
        set_setting("simulate_outage", "true" if simulate else "false")
        db.session.commit()
        return jsonify({"simulateOutage": simulate})

    @bp.post("/settings/reset-demo")
    @require_auth(role="GESTOR")
    def reset_demo():
        seed_database(force_reset=True)
        return jsonify({"ok": True, "message": "Base de demonstração reinicializada com sucesso."})

    @bp.post("/admin/backup")
    @require_auth(role="GESTOR")
    def trigger_backup():
        """Executa estratégia de backup (binário/dump + snapshot JSON lógico) — Edital 5.5 e 8.1."""
        logical = {
            "users": [u.to_dict() for u in User.query.all()],
            "desks": [d.to_dict() for d in Desk.query.all()],
            "tickets": [t.to_dict() for t in Ticket.query.all()],
            "callEvents": [e.to_dict() for e in CallEvent.query.all()],
        }
        result = run_backup(current_app.config["SQLALCHEMY_DATABASE_URI"], logical_payload=logical)
        return jsonify({"ok": True, "backup": result}), 201

    return bp
