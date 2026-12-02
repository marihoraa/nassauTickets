from flask import Blueprint, jsonify, request
from services.auth_service import require_auth
from services.ticket_service import (
    build_audit_report,
    build_detailed_report,
    build_performance_report,
    build_summary_report,
    build_tm_report,
    get_access_logs,
    get_reconciliation_logs,
)


def create_report_blueprint(name: str = "reports", url_prefix: str = "/api/v1/reports") -> Blueprint:
    bp = Blueprint(name, __name__, url_prefix=url_prefix)

    @bp.get("/summary")
    @require_auth(role="GESTOR")
    def summary():
        period = request.args.get("period", "daily")
        return jsonify(build_summary_report(period))

    @bp.get("/tm")
    @require_auth(role="GESTOR")
    def tm_report():
        """Relatório dedicado de Tempo Médio (TM) e Tempo Médio de Espera (TME) — Edital 5.4."""
        period = request.args.get("period", "daily")
        return jsonify(build_tm_report(period))

    @bp.get("/performance")
    @require_auth(role="GESTOR")
    def performance_report():
        """Indicadores de desempenho (espera, atendimento, abandono, por guichê e por atendente) — Edital 5.6."""
        period = request.args.get("period", "daily")
        return jsonify(build_performance_report(period))

    @bp.get("/detailed")
    @require_auth(role="GESTOR")
    def detailed():
        period = request.args.get("period", "daily")
        ticket_type = request.args.get("type", "ALL")
        query = request.args.get("q", "")
        return jsonify({"rows": build_detailed_report(period, ticket_type, query)})

    @bp.get("/audit")
    @require_auth(role="GESTOR")
    def audit():
        period = request.args.get("period", "daily")
        return jsonify({"rows": build_audit_report(period)})

    @bp.get("/reconciliations")
    @require_auth(role="GESTOR")
    def reconciliations():
        return jsonify({"rows": get_reconciliation_logs()})

    @bp.get("/access-logs")
    @require_auth(role="GESTOR")
    def access_logs():
        """Logs de acesso administrativo em conformidade com a LGPD — Edital 5.3."""
        return jsonify({"rows": get_access_logs()})

    return bp
