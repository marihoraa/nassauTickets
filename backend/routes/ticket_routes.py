from flask import Blueprint, g, jsonify, request
from models import Desk
from services.auth_service import get_current_user_from_request, require_auth
from services.ticket_service import (
    call_next_ticket,
    discard_remaining_queue,
    emit_ticket,
    finish_service,
    get_contingency_snapshot,
    get_daily_sequence_counters,
    get_panel_recent_calls,
    get_queue_summary,
    get_shift_status,
    mark_no_show,
    recall_ticket,
    reconcile_outage_batch,
    start_service,
)


def create_ticket_blueprint(name: str = "tickets", url_prefix: str = "/api/v1/tickets") -> Blueprint:
    bp = Blueprint(name, __name__, url_prefix=url_prefix)

    @bp.get("/panel")
    def panel_view():
        """Endpoint público do Painel TV: retorna apenas as 5 últimas senhas chamadas + dados de áudio."""
        desks = [d.to_dict() for d in Desk.query.order_by(Desk.number.asc()).all()]
        return jsonify({
            "recentCalls": get_panel_recent_calls(),
            "shift": get_shift_status(auto_discard_if_closed=True),
            "queue": get_queue_summary(),
            "desks": desks,
            "dailySequences": get_daily_sequence_counters(),
        })

    @bp.get("/contingency-snapshot")
    @require_auth()
    def contingency_snapshot():
        return jsonify(get_contingency_snapshot())

    @bp.post("/reconcile-outage")
    def reconcile_outage():
        payload = request.get_json(silent=True) or {}
        actor = get_current_user_from_request()
        result = reconcile_outage_batch(payload, actor_user=actor)
        return jsonify(result), 200

    @bp.get("/queue-summary")
    def queue_summary():
        return jsonify(get_queue_summary())

    @bp.post("")
    def create_ticket():
        """Emissão anônima pelo Totem (AC / LGPD)."""
        data = request.get_json(silent=True) or {}
        ticket_type = (data.get("type") or "").upper()
        ticket = emit_ticket(ticket_type)
        return jsonify({"ticket": ticket.to_dict()}), 201

    @bp.post("/call-next")
    @require_auth()
    def call_next():
        data = request.get_json(silent=True) or {}
        desk_number = data.get("deskNumber", 1)
        idempotency_key = request.headers.get("Idempotency-Key")
        ticket, audio = call_next_ticket(
            g.current_user, desk_number, idempotency_key=idempotency_key
        )
        if not ticket:
            return jsonify({
                "ticket": None,
                "audioAnnouncement": None,
                "message": "Não há senhas aguardando na fila.",
            }), 200
        return jsonify({"ticket": ticket.to_dict(), "audioAnnouncement": audio})

    @bp.post("/<ticket_id>/recall")
    @require_auth()
    def recall(ticket_id):
        ticket, audio = recall_ticket(ticket_id)
        return jsonify({"ticket": ticket.to_dict(), "audioAnnouncement": audio})

    @bp.post("/<ticket_id>/start")
    @require_auth()
    def start(ticket_id):
        ticket = start_service(ticket_id)
        return jsonify({"ticket": ticket.to_dict()})

    @bp.post("/<ticket_id>/finish")
    @require_auth()
    def finish(ticket_id):
        data = request.get_json(silent=True) or {}
        simulate_tm = bool(data.get("simulateTm", False))
        ticket = finish_service(ticket_id, simulate_tm=simulate_tm)
        return jsonify({"ticket": ticket.to_dict()})

    @bp.post("/<ticket_id>/no-show")
    @require_auth()
    def no_show(ticket_id):
        ticket = mark_no_show(ticket_id)
        return jsonify({"ticket": ticket.to_dict()})

    @bp.post("/discard-remaining")
    @require_auth(role="GESTOR")
    def discard_remaining():
        count = discard_remaining_queue()
        return jsonify({"discardedCount": count})

    return bp
