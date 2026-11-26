import os
import time
import uuid
from datetime import datetime, timezone
from flask import Flask, g, jsonify, request
from flask_cors import CORS
from sqlalchemy import inspect, text
from sqlalchemy.exc import SQLAlchemyError
from config import Config
from models import AccessLog, db
from routes.admin_routes import create_admin_blueprint
from routes.auth_routes import create_auth_blueprint
from routes.docs_routes import docs_bp
from routes.report_routes import create_report_blueprint
from routes.simulation_routes import create_simulation_blueprint
from routes.ticket_routes import create_ticket_blueprint
from seed import seed_database
from services.auth_service import get_current_user_from_request
from services.observability import configure_structured_logging, metrics_collector
from services.ticket_service import BusinessError, get_queue_summary, get_setting

logger = configure_structured_logging()


def _error_payload(message: str, code: str) -> dict:
    return {
        "error": message,
        "code": code,
        "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "requestId": getattr(g, "request_id", None),
    }


def _ensure_schema_migrations():
    """Garante compatibilidade automática caso já exista um banco SQLite/MySQL anterior."""
    inspector = inspect(db.engine)
    tables = inspector.get_table_names()
    if "tickets" in tables:
        cols = {col["name"] for col in inspector.get_columns("tickets")}
        if "reconciled_from_outage" not in cols:
            db.session.execute(
                text(
                    "ALTER TABLE tickets ADD COLUMN reconciled_from_outage BOOLEAN NOT NULL DEFAULT 0"
                )
            )
            db.session.commit()


def create_app(test_config: dict | None = None):
    app = Flask(__name__)
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)

    CORS(
        app,
        resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}},
        allow_headers=["Content-Type", "Authorization", "Idempotency-Key", "X-Request-ID"],
        expose_headers=["X-Request-ID", "X-API-Version"],
    )

    db.init_app(app)

    @app.before_request
    def start_request_context():
        g.request_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex[:12]
        g.started_at = time.perf_counter()

        # Simulação de queda do banco (Disaster Recovery)
        if request.method == "OPTIONS":
            return None
        if (
            request.path.startswith("/api/")
            and not request.path.startswith("/api/settings/outage")
            and not request.path.startswith("/api/v1/settings/outage")
            and not request.path.startswith("/api/docs")
            and not request.path.startswith("/api/v1/docs")
            and not request.path.startswith("/api/openapi.json")
            and not request.path.startswith("/api/v1/openapi.json")
        ):
            try:
                if get_setting("simulate_outage", "false") == "true":
                    return (
                        jsonify(
                            _error_payload(
                                "Falha simulada de servidor/banco de dados (Disaster Recovery).",
                                "SERVER_UNAVAILABLE",
                            )
                        ),
                        503,
                    )
            except SQLAlchemyError:
                db.session.rollback()
                return (
                    jsonify(
                        _error_payload(
                            "Falha de comunicação com o banco de dados.",
                            "DATABASE_UNAVAILABLE",
                        )
                    ),
                    503,
                )
        return None

    @app.after_request
    def finalize_response(response):
        # Cabeçalhos de segurança OWASP + rastreabilidade
        response.headers["X-Request-ID"] = getattr(g, "request_id", "")
        response.headers["X-API-Version"] = "v1"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        if request.path.startswith("/api/v1/auth") or request.path.startswith("/api/v1/reports"):
            response.headers["Cache-Control"] = "no-store"

        elapsed_ms = round((time.perf_counter() - getattr(g, "started_at", time.perf_counter())) * 1000, 2)
        metrics_collector.record(request.method, request.path, response.status_code, elapsed_ms)

        user = getattr(g, "current_user", None)
        logger.info(
            "http_request",
            extra={
                "extra_fields": {
                    "requestId": getattr(g, "request_id", None),
                    "method": request.method,
                    "path": request.path,
                    "status": response.status_code,
                    "latencyMs": elapsed_ms,
                    "userRole": user.role if user else "ANONYMOUS",
                }
            },
        )

        # Registro de acesso LGPD em rotas administrativas/relatórios/autenticação
        is_sensitive_route = any(
            seg in request.path for seg in ("/reports/", "/users", "/admin/", "/auth/login")
        )
        if is_sensitive_route and response.status_code != 503 and not app.config.get("TESTING_SKIP_ACCESS_LOG"):
            try:
                if user is None and request.headers.get("Authorization"):
                    user = get_current_user_from_request()
                db.session.add(
                    AccessLog(
                        id=f"acc-{uuid.uuid4().hex[:12]}",
                        request_id=getattr(g, "request_id", None),
                        user_id=user.id if user else None,
                        user_role=user.role if user else "UNAUTHENTICATED",
                        method=request.method,
                        path=request.path[:255],
                        status_code=response.status_code,
                        client_ip=(request.remote_addr or "")[:64],
                        latency_ms=int(elapsed_ms),
                    )
                )
                db.session.commit()
            except Exception:
                db.session.rollback()

        return response

    @app.get("/api/health")
    @app.get("/api/v1/health")
    def health():
        try:
            db.session.execute(text("SELECT 1"))
            return jsonify({
                "status": "ok",
                "version": "v1",
                "database": db.engine.dialect.name,
                "service": "nassauTickets-python-api",
                "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            })
        except Exception as exc:
            return jsonify({
                "status": "error",
                "code": "DATABASE_UNAVAILABLE",
                "detail": str(exc),
            }), 503

    @app.get("/api/metrics")
    @app.get("/api/v1/metrics")
    def metrics():
        snap = metrics_collector.snapshot()
        try:
            queue = get_queue_summary()
            snap["queueCounts"] = queue["counts"]
            snap["databaseHealthy"] = True
        except Exception:
            snap["databaseHealthy"] = False
        return jsonify(snap)

    @app.errorhandler(SQLAlchemyError)
    def handle_db_error(_err):
        db.session.rollback()
        return jsonify(_error_payload("Falha de comunicação com o banco de dados.", "DATABASE_UNAVAILABLE")), 503

    @app.errorhandler(BusinessError)
    def handle_business_error(err: BusinessError):
        return jsonify(_error_payload(err.message, err.code)), err.status_code

    @app.errorhandler(404)
    def handle_not_found(_):
        return jsonify(_error_payload("Rota não encontrada.", "NOT_FOUND")), 404

    @app.errorhandler(405)
    def handle_method_not_allowed(_):
        return jsonify(_error_payload("Método HTTP não permitido nesta rota.", "METHOD_NOT_ALLOWED")), 405

    # API Versionada Oficial (/api/v1/...)
    app.register_blueprint(create_auth_blueprint("auth_v1", "/api/v1/auth"))
    app.register_blueprint(create_ticket_blueprint("tickets_v1", "/api/v1/tickets"))
    app.register_blueprint(create_report_blueprint("reports_v1", "/api/v1/reports"))
    app.register_blueprint(create_admin_blueprint("admin_v1", "/api/v1"))
    app.register_blueprint(create_simulation_blueprint("simulation_v1", "/api/v1/simulation"))

    # Aliases retrocompatíveis (/api/...) para clientes que apontem para /api sem versão
    app.register_blueprint(create_auth_blueprint("auth_legacy", "/api/auth"))
    app.register_blueprint(create_ticket_blueprint("tickets_legacy", "/api/tickets"))
    app.register_blueprint(create_report_blueprint("reports_legacy", "/api/reports"))
    app.register_blueprint(create_admin_blueprint("admin_legacy", "/api"))
    app.register_blueprint(create_simulation_blueprint("simulation_legacy", "/api/simulation"))

    # Documentação interativa Swagger UI + OpenAPI JSON
    app.register_blueprint(docs_bp)

    with app.app_context():
        db.create_all()
        _ensure_schema_migrations()
        if not app.config.get("SKIP_SEED"):
            seed_database(force_reset=False)

    return app


app = create_app()

if __name__ == "__main__":
    host = os.getenv("HOST", "0.0.0.0")
    port = int(os.getenv("PORT", "5000"))
    debug = os.getenv("FLASK_DEBUG", "true").lower() == "true"
    app.run(host=host, port=port, debug=debug)
