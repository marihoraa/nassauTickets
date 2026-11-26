import threading
from flask import Blueprint, current_app, g, jsonify, request
from models import Desk
from services.auth_service import require_auth
from services.ticket_service import call_next_ticket, emit_ticket, run_batch_simulation


def create_simulation_blueprint(name: str = "simulation", url_prefix: str = "/api/v1/simulation") -> Blueprint:
    bp = Blueprint(name, __name__, url_prefix=url_prefix)

    @bp.post("/run")
    @require_auth(role="GESTOR")
    def run_sim():
        """
        Simula N atendimentos aplicando as distribuições oficiais de TM (SP 15±5m, SG 5±3m,
        SE 1m 95% / 5m 5%), ~5% de abandono e alternância [SP] -> [SE|SG].
        """
        data = request.get_json(silent=True) or {}
        count = int(data.get("count", 40))
        seed_value = data.get("seed")
        result = run_batch_simulation(count=count, seed_value=seed_value)
        return jsonify(result), 201

    @bp.post("/concurrency-demo")
    @require_auth(role="GESTOR")
    def concurrency_demo():
        """
        Demonstra ao vivo chamadas simultâneas (multi-thread) por múltiplos guichês,
        comprovando ausência total de duplicidade na atribuição de senhas (Edital 5.2).
        """
        data = request.get_json(silent=True) or {}
        num_workers = max(2, min(int(data.get("workers", 4)), 4))

        # Garante senhas novas disponíveis na fila para o teste
        emitted_codes = []
        for tp in ("SP", "SE", "SG", "SP")[:num_workers]:
            tkt = emit_ticket(tp)
            emitted_codes.append(tkt.code)

        active_desks = [
            d.number
            for d in Desk.query.filter_by(active=True).order_by(Desk.number.asc()).limit(num_workers).all()
        ]

        app = current_app._get_current_object()
        actor = g.current_user
        barrier = threading.Barrier(len(active_desks))
        results = []
        results_lock = threading.Lock()

        def worker(desk_num: int):
            with app.app_context():
                try:
                    barrier.wait(timeout=5)
                    tkt, _ = call_next_ticket(actor, desk_num)
                    entry = {
                        "deskNumber": desk_num,
                        "ticketCode": tkt.code if tkt else None,
                        "status": "ASSIGNED" if tkt else "EMPTY_QUEUE",
                    }
                except Exception as exc:
                    entry = {
                        "deskNumber": desk_num,
                        "ticketCode": None,
                        "status": "BLOCKED",
                        "detail": str(exc),
                    }
                with results_lock:
                    results.append(entry)

        threads = [threading.Thread(target=worker, args=(dn,)) for dn in active_desks]
        for th in threads:
            th.start()
        for th in threads:
            th.join()

        assigned_codes = [r["ticketCode"] for r in results if r["ticketCode"]]
        duplicates_found = len(assigned_codes) != len(set(assigned_codes))

        return jsonify({
            "strategy": "Lock pessimista (SELECT ... FOR UPDATE SKIP LOCKED no MySQL 8.0) + Lock transacional + Idempotency-Key",
            "workers": len(active_desks),
            "preEmittedTickets": emitted_codes,
            "assignments": sorted(results, key=lambda x: x["deskNumber"]),
            "uniqueTicketsAssigned": len(set(assigned_codes)),
            "duplicatesFound": duplicates_found,
        })

    return bp
