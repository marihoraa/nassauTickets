import json
import random
import threading
import uuid
from datetime import timedelta
from sqlalchemy import func
from models import (
    AccessLog,
    CallEvent,
    Desk,
    IdempotencyRecord,
    OutageReconciliation,
    SystemSetting,
    Ticket,
    User,
    db,
    parse_iso_dt,
    utc_now,
)
from services.rules import (
    ACTIVE_DESK_STATES,
    TICKET_STATES,
    TICKET_TYPES,
    build_ticket_code,
    get_date_key,
    get_expected_next_cycle_slot,
    get_priority_order,
    is_within_business_hours,
)
from services.simulation_service import (
    build_audio_announcement_payload,
    sample_simulated_duration_seconds,
    should_simulate_no_show,
)
from services.state_machine import (
    InvalidStateTransitionError,
    validate_transition,
)
from services.validation import validate_desk_number, validate_period

# Lock de processo para SQLite + complemento ao SELECT ... FOR UPDATE SKIP LOCKED do MySQL 8.0
_call_lock = threading.Lock()


class BusinessError(Exception):
    def __init__(self, message: str, status_code: int = 400, code: str = "BUSINESS_ERROR"):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code


def get_setting(key: str, default: str = "") -> str:
    row = SystemSetting.query.get(key)
    return row.value if row else default


def set_setting(key: str, value: str) -> None:
    row = SystemSetting.query.get(key)
    if row:
        row.value = value
    else:
        db.session.add(SystemSetting(key=key, value=value))


def get_shift_status(auto_discard_if_closed: bool = False) -> dict:
    mode = get_setting("shift_mode", "simulated_open")
    simulate_outage = get_setting("simulate_outage", "false") == "true"
    is_open = is_within_business_hours(mode)

    # Se estiver em modo horário real e fora do expediente (após 17h), descarta fila pendente automaticamente
    if auto_discard_if_closed and not is_open and mode == "real":
        discard_remaining_queue()

    return {
        "shiftMode": mode,
        "isOpen": is_open,
        "simulateOutage": simulate_outage,
        "businessHours": {"openHour": 7, "closeHour": 17},
    }


def _record_call_event(ticket: Ticket, is_last_call: bool = False, called_at=None) -> CallEvent:
    CallEvent.query.filter_by(ticket_id=ticket.id).delete()
    event = CallEvent(
        event_id=f"evt-{uuid.uuid4().hex[:12]}",
        ticket_id=ticket.id,
        code=ticket.code,
        type=ticket.type,
        sequence=ticket.sequence,
        desk_number=ticket.desk_number or 1,
        attendant_name=ticket.attendant_name or "Atendente",
        called_at=called_at or utc_now(),
        is_last_call=is_last_call,
    )
    db.session.add(event)
    return event


def get_panel_recent_calls() -> list[dict]:
    """
    Regra estrita do laboratório:
    Retorna APENAS as 5 últimas senhas chamadas. NUNCA inclui a próxima senha da fila.
    Cada item inclui `audioAnnouncement` com prioridade, sequencial, guichê e flag `isLastCall`.
    """
    events = CallEvent.query.order_by(CallEvent.called_at.desc()).limit(5).all()
    return [e.to_dict() for e in events]


def get_daily_sequence_counters() -> dict:
    today_key = get_date_key(utc_now())
    result = {"dateKey": today_key, "SP": 0, "SE": 0, "SG": 0}
    for code in ("SP", "SE", "SG"):
        max_seq = (
            db.session.query(func.max(Ticket.sequence))
            .filter(Ticket.date_key == today_key, Ticket.type == code)
            .scalar()
        ) or 0
        result[code] = int(max_seq)
    return result


def get_queue_summary() -> dict:
    waiting = Ticket.query.filter_by(
        status=TICKET_STATES["AGUARDANDO"],
        discarded=False,
    ).all()

    counts = {
        "total": len(waiting),
        "SP": sum(1 for t in waiting if t.type == "SP"),
        "SE": sum(1 for t in waiting if t.type == "SE"),
        "SG": sum(1 for t in waiting if t.type == "SG"),
    }

    active_tickets = Ticket.query.filter(Ticket.status.in_(ACTIVE_DESK_STATES)).all()

    active_by_desk = {
        str(t.desk_number): t.to_dict()
        for t in active_tickets
        if t.desk_number is not None
    }

    last_priority = get_setting("last_called_priority", "SE")

    return {
        "counts": counts,
        "activeByDesk": active_by_desk,
        "lastCalledPriority": last_priority,
        "expectedNextSlot": get_expected_next_cycle_slot(last_priority),
    }


def get_contingency_snapshot() -> dict:
    waiting_tickets = (
        Ticket.query.filter_by(status=TICKET_STATES["AGUARDANDO"], discarded=False)
        .order_by(Ticket.issued_at.asc())
        .all()
    )
    active_tickets = Ticket.query.filter(Ticket.status.in_(ACTIVE_DESK_STATES)).all()
    desks = Desk.query.order_by(Desk.number.asc()).all()

    return {
        "waitingTickets": [t.to_dict() for t in waiting_tickets],
        "activeTickets": [t.to_dict() for t in active_tickets],
        "recentCalls": get_panel_recent_calls(),
        "desks": [d.to_dict() for d in desks],
        "dailySequences": get_daily_sequence_counters(),
        "lastCalledPriority": get_setting("last_called_priority", "SE"),
        "shift": get_shift_status(),
    }


def emit_ticket(ticket_type: str) -> Ticket:
    shift = get_shift_status(auto_discard_if_closed=True)
    if not shift["isOpen"]:
        raise BusinessError(
            "Expediente encerrado. A emissão de senhas funciona das 07:00 às 17:00.",
            status_code=403,
            code="SHIFT_CLOSED",
        )

    cleaned_type = (ticket_type or "").strip().upper()
    if cleaned_type not in TICKET_TYPES:
        raise BusinessError("Tipo de senha inválido. Utilize SP, SE ou SG.", 400, "INVALID_TICKET_TYPE")

    with _call_lock:
        now = utc_now()
        today_key = get_date_key(now)

        max_seq = (
            db.session.query(func.max(Ticket.sequence))
            .filter(Ticket.date_key == today_key, Ticket.type == cleaned_type)
            .scalar()
        ) or 0
        next_seq = max_seq + 1
        code = build_ticket_code(cleaned_type, next_seq, now)

        # Valida formalmente a transição EMITIDA -> AGUARDANDO na máquina de estados
        validate_transition(TICKET_STATES["EMITIDA"], TICKET_STATES["AGUARDANDO"])

        ticket = Ticket(
            id=f"tkt-{uuid.uuid4().hex[:12]}",
            code=code,
            type=cleaned_type,
            sequence=next_seq,
            date_key=today_key,
            status=TICKET_STATES["AGUARDANDO"],
            issued_at=now,
            discarded=False,
            reconciled_from_outage=False,
            state_history=[TICKET_STATES["EMITIDA"], TICKET_STATES["AGUARDANDO"]],
        )
        db.session.add(ticket)
        db.session.commit()
        return ticket


def call_next_ticket(attendant, desk_number: int, idempotency_key: str | None = None) -> tuple[Ticket | None, dict | None]:
    shift = get_shift_status(auto_discard_if_closed=True)
    if not shift["isOpen"]:
        raise BusinessError(
            "Expediente encerrado (07h–17h). Novas chamadas estão bloqueadas; finalize apenas atendimentos em andamento.",
            status_code=403,
            code="SHIFT_CLOSED",
        )

    try:
        desk_num = validate_desk_number(desk_number)
    except ValueError as exc:
        raise BusinessError(str(exc), 400, "INVALID_DESK")

    desk = Desk.query.get(desk_num)
    if not desk or not desk.active:
        raise BusinessError(f"Guichê {desk_num:02d} não encontrado ou inativo.", 400, "DESK_INACTIVE")

    # Idempotency-Key para proteção contra retentativas/cliques duplicados
    if idempotency_key:
        existing_idem = IdempotencyRecord.query.get(idempotency_key)
        if existing_idem:
            cached = json.loads(existing_idem.response_json)
            if cached.get("ticketId"):
                tkt = Ticket.query.get(cached["ticketId"])
                audio = (
                    build_audio_announcement_payload(tkt.type, tkt.sequence, tkt.desk_number or desk_num, False)
                    if tkt
                    else None
                )
                return tkt, audio
            return None, None

    with _call_lock:
        busy = Ticket.query.filter(
            Ticket.desk_number == desk_num,
            Ticket.status.in_(ACTIVE_DESK_STATES),
        ).first()
        if busy:
            raise BusinessError(
                f"O Guichê {desk_num:02d} já possui a senha {busy.code} em andamento.",
                status_code=409,
                code="DESK_BUSY",
            )

        last_priority = get_setting("last_called_priority", "SE")
        priority_order = get_priority_order(last_priority)

        dialect = db.engine.dialect.name
        candidate = None
        for prio in priority_order:
            q = Ticket.query.filter_by(
                status=TICKET_STATES["AGUARDANDO"],
                discarded=False,
                type=prio,
            ).order_by(Ticket.issued_at.asc())

            # Em MySQL 8.0, usa bloqueio pessimista com SKIP LOCKED para concorrência multi-processo
            if dialect == "mysql":
                q = q.with_for_update(skip_locked=True)

            candidate = q.first()
            if candidate:
                break

        if not candidate:
            return None, None

        validate_transition(candidate.status, TICKET_STATES["CHAMADA"])

        now = utc_now()
        history = list(candidate.state_history or [])
        history.append(TICKET_STATES["CHAMADA"])

        candidate.status = TICKET_STATES["CHAMADA"]
        candidate.first_called_at = now
        candidate.desk_number = desk_num
        candidate.attendant_id = attendant.id
        candidate.attendant_name = attendant.name
        candidate.state_history = history

        set_setting("last_called_priority", candidate.type)
        _record_call_event(candidate, is_last_call=False)

        if idempotency_key:
            db.session.add(
                IdempotencyRecord(
                    idempotency_key=idempotency_key,
                    response_json=json.dumps({"ticketId": candidate.id}),
                )
            )

        db.session.commit()
        audio = build_audio_announcement_payload(
            ticket_type=candidate.type,
            sequence=candidate.sequence,
            desk_number=desk_num,
            is_last_call=False,
        )
        return candidate, audio


def recall_ticket(ticket_id: str) -> tuple[Ticket, dict]:
    ticket = Ticket.query.get(ticket_id)
    if not ticket:
        raise BusinessError("Senha não encontrada.", 404, "TICKET_NOT_FOUND")

    try:
        validate_transition(
            ticket.status,
            TICKET_STATES["CHAMADA_NOVAMENTE"],
            custom_reason='A segunda chamada ("Última chamada") só pode ser acionada a partir do estado CHAMADA.',
        )
    except InvalidStateTransitionError as exc:
        raise BusinessError(exc.message, 409, "INVALID_STATE_TRANSITION")

    now = utc_now()
    history = list(ticket.state_history or [])
    history.append(TICKET_STATES["CHAMADA_NOVAMENTE"])

    ticket.status = TICKET_STATES["CHAMADA_NOVAMENTE"]
    ticket.second_called_at = now
    ticket.state_history = history

    _record_call_event(ticket, is_last_call=True)
    db.session.commit()
    audio = build_audio_announcement_payload(
        ticket_type=ticket.type,
        sequence=ticket.sequence,
        desk_number=ticket.desk_number or 1,
        is_last_call=True,
    )
    return ticket, audio


def start_service(ticket_id: str) -> Ticket:
    ticket = Ticket.query.get(ticket_id)
    if not ticket:
        raise BusinessError("Senha não encontrada.", 404, "TICKET_NOT_FOUND")

    try:
        validate_transition(
            ticket.status,
            TICKET_STATES["EM_ATENDIMENTO"],
            custom_reason="Só é possível iniciar atendimento para uma senha nos estados CHAMADA ou CHAMADA_NOVAMENTE.",
        )
    except InvalidStateTransitionError as exc:
        raise BusinessError(exc.message, 409, "INVALID_STATE_TRANSITION")

    now = utc_now()
    history = list(ticket.state_history or [])
    history.append(TICKET_STATES["EM_ATENDIMENTO"])

    ticket.status = TICKET_STATES["EM_ATENDIMENTO"]
    ticket.started_at = now
    ticket.state_history = history

    db.session.commit()
    return ticket


def finish_service(ticket_id: str, simulate_tm: bool = False) -> Ticket:
    ticket = Ticket.query.get(ticket_id)
    if not ticket:
        raise BusinessError("Senha não encontrada.", 404, "TICKET_NOT_FOUND")

    try:
        validate_transition(
            ticket.status,
            TICKET_STATES["ATENDIDA"],
            custom_reason="Só é possível finalizar uma senha que esteja no estado EM_ATENDIMENTO.",
        )
    except InvalidStateTransitionError as exc:
        raise BusinessError(exc.message, 409, "INVALID_STATE_TRANSITION")

    now = utc_now()
    started = ticket.started_at or now
    if simulate_tm:
        duration = sample_simulated_duration_seconds(ticket.type)
    else:
        duration = max(1, int((now - started).total_seconds()))

    history = list(ticket.state_history or [])
    history.append(TICKET_STATES["ATENDIDA"])

    ticket.status = TICKET_STATES["ATENDIDA"]
    ticket.finished_at = now
    ticket.duration_seconds = duration
    ticket.state_history = history

    db.session.commit()
    return ticket


def mark_no_show(ticket_id: str) -> Ticket:
    ticket = Ticket.query.get(ticket_id)
    if not ticket:
        raise BusinessError("Senha não encontrada.", 404, "TICKET_NOT_FOUND")

    try:
        validate_transition(
            ticket.status,
            TICKET_STATES["NAO_COMPARECEU"],
            custom_reason="Conforme regra do laboratório, a senha só passa para NÃO_COMPARECEU após duas chamadas (estado CHAMADA_NOVAMENTE).",
        )
    except InvalidStateTransitionError as exc:
        raise BusinessError(exc.message, 409, "INVALID_STATE_TRANSITION")

    history = list(ticket.state_history or [])
    history.append(TICKET_STATES["NAO_COMPARECEU"])

    ticket.status = TICKET_STATES["NAO_COMPARECEU"]
    ticket.started_at = None
    ticket.finished_at = None
    ticket.duration_seconds = None
    ticket.state_history = history

    db.session.commit()
    return ticket


def discard_remaining_queue() -> int:
    waiting = Ticket.query.filter_by(
        status=TICKET_STATES["AGUARDANDO"],
        discarded=False,
    ).all()
    if not waiting:
        return 0
    now = utc_now()
    for t in waiting:
        t.discarded = True
        t.discarded_at = now
    db.session.commit()
    return len(waiting)


def run_batch_simulation(count: int = 40, seed_value: int | None = None) -> dict:
    """
    Simula um lote realista de atendimentos respeitando todas as regras do Edital 5.1:
    - Distribuição SP (15 ± 5 min), SG (5 ± 3 min), SE (1 min em 95%, 5 min em 5%)
    - ~5% de abandono (NÃO_COMPARECEU após 2 chamadas)
    - Alternância [SP] -> [SE|SG] -> [SP] -> [SE|SG]
    """
    safe_count = max(1, min(int(count), 200))
    rng = random.Random(seed_value)
    attendants = User.query.filter_by(active=True).all()
    desks = Desk.query.filter_by(active=True).order_by(Desk.number.asc()).all()
    if not attendants or not desks:
        raise BusinessError("É necessário ter ao menos um atendente e um guichê ativos.", 400)

    now = utc_now()
    today_key = get_date_key(now)

    # Emite lote equilibrado de senhas
    type_pool = rng.choices(["SP", "SE", "SG"], weights=[0.30, 0.25, 0.45], k=safe_count)
    created_ids = []
    with _call_lock:
        max_by_type = {}
        for tp in ("SP", "SE", "SG"):
            max_by_type[tp] = (
                db.session.query(func.max(Ticket.sequence))
                .filter(Ticket.date_key == today_key, Ticket.type == tp)
                .scalar()
            ) or 0

        for idx, tp in enumerate(type_pool):
            max_by_type[tp] += 1
            seq = max_by_type[tp]
            issued = now - timedelta(minutes=safe_count - idx)
            tkt = Ticket(
                id=f"sim-{uuid.uuid4().hex[:10]}",
                code=build_ticket_code(tp, seq, issued),
                type=tp,
                sequence=seq,
                date_key=today_key,
                status=TICKET_STATES["AGUARDANDO"],
                issued_at=issued,
                discarded=False,
                reconciled_from_outage=False,
                state_history=[TICKET_STATES["EMITIDA"], TICKET_STATES["AGUARDANDO"]],
            )
            db.session.add(tkt)
            created_ids.append(tkt.id)
        db.session.commit()

    # Processa as senhas simuladas respeitando o ciclo [SP] -> [SE|SG]
    attended_count = 0
    no_show_count = 0
    call_sequence = []
    last_priority = get_setting("last_called_priority", "SE")

    remaining = (
        Ticket.query.filter(Ticket.id.in_(created_ids))
        .order_by(Ticket.issued_at.asc())
        .all()
    )
    pool = list(remaining)

    while pool:
        order = get_priority_order(last_priority)
        chosen = None
        for prio in order:
            chosen = next((t for t in pool if t.type == prio), None)
            if chosen:
                break
        if not chosen:
            break
        pool.remove(chosen)

        aa = rng.choice(attendants)
        desk = rng.choice(desks)
        wait_sec = rng.randint(45, 420)
        first_call = chosen.issued_at + timedelta(seconds=wait_sec)
        is_no_show = should_simulate_no_show(rng, rate=0.05)

        chosen.first_called_at = first_call
        chosen.desk_number = desk.number
        chosen.attendant_id = aa.id
        chosen.attendant_name = aa.name

        if is_no_show:
            second_call = first_call + timedelta(seconds=60)
            chosen.second_called_at = second_call
            chosen.status = TICKET_STATES["NAO_COMPARECEU"]
            chosen.state_history = [
                "EMITIDA",
                "AGUARDANDO",
                "CHAMADA",
                "CHAMADA_NOVAMENTE",
                "NÃO_COMPARECEU",
            ]
            no_show_count += 1
        else:
            dur_sec = sample_simulated_duration_seconds(chosen.type, rng)
            started = first_call + timedelta(seconds=rng.randint(10, 35))
            finished = started + timedelta(seconds=dur_sec)
            chosen.started_at = started
            chosen.finished_at = finished
            chosen.duration_seconds = dur_sec
            chosen.status = TICKET_STATES["ATENDIDA"]
            chosen.state_history = [
                "EMITIDA",
                "AGUARDANDO",
                "CHAMADA",
                "EM_ATENDIMENTO",
                "ATENDIDA",
            ]
            attended_count += 1

        last_priority = chosen.type
        call_sequence.append(chosen.type)
        _record_call_event(
            chosen,
            is_last_call=is_no_show,
            called_at=chosen.second_called_at or chosen.first_called_at,
        )

    set_setting("last_called_priority", last_priority)
    db.session.commit()

    return {
        "simulatedTotal": safe_count,
        "attendedCount": attended_count,
        "noShowCount": no_show_count,
        "abandonmentRatePercent": round(no_show_count / safe_count * 100.0, 2),
        "sampleCallOrder": call_sequence[:20],
    }


def _ensure_valid_desk(desk_number: int | None) -> int | None:
    if desk_number is None:
        return None
    desk = Desk.query.get(int(desk_number))
    return desk.number if desk else 1


def _ensure_valid_attendant_id(attendant_id: str | None) -> str | None:
    if not attendant_id:
        return None
    user = User.query.get(attendant_id)
    return user.id if user else None


def reconcile_outage_batch(payload: dict, actor_user=None) -> dict:
    batch_id = (payload.get("batchId") or "").strip() or f"batch-{uuid.uuid4().hex[:12]}"

    existing_log = OutageReconciliation.query.filter_by(batch_id=batch_id).first()
    if existing_log:
        return {
            "alreadyReconciled": True,
            "reconciliation": existing_log.to_dict(),
        }

    emitted_items = payload.get("emittedTickets") or []
    called_items = payload.get("calledTickets") or []
    last_priority = payload.get("lastCalledPriority")
    outage_started_at = parse_iso_dt(payload.get("outageStartedAt"))

    with _call_lock:
        now = utc_now()
        emitted_synced = 0
        removed_codes = []
        id_alias_map = {}

        for item in emitted_items:
            t_type = (item.get("type") or "").upper()
            if t_type not in TICKET_TYPES:
                continue

            raw_id = item.get("id") or f"tkt-{uuid.uuid4().hex[:12]}"
            raw_code = (item.get("code") or "").strip()
            issued_dt = parse_iso_dt(item.get("issuedAt")) or now
            date_key = item.get("dateKey") or get_date_key(issued_dt)

            existing = Ticket.query.get(raw_id) or (
                Ticket.query.filter_by(code=raw_code).first() if raw_code else None
            )
            if existing:
                id_alias_map[raw_id] = existing
                continue

            seq = int(item.get("sequence") or 0)
            code = raw_code
            if not code or seq <= 0 or Ticket.query.filter_by(code=code).first():
                max_seq = (
                    db.session.query(func.max(Ticket.sequence))
                    .filter(Ticket.date_key == date_key, Ticket.type == t_type)
                    .scalar()
                ) or 0
                seq = max_seq + 1
                code = build_ticket_code(t_type, seq, issued_dt)

            ticket = Ticket(
                id=raw_id,
                code=code,
                type=t_type,
                sequence=seq,
                date_key=date_key,
                status=TICKET_STATES["AGUARDANDO"],
                issued_at=issued_dt,
                discarded=False,
                reconciled_from_outage=True,
                state_history=[TICKET_STATES["EMITIDA"], TICKET_STATES["AGUARDANDO"]],
            )
            db.session.add(ticket)
            db.session.flush()
            id_alias_map[raw_id] = ticket
            emitted_synced += 1

        for item in called_items:
            raw_id = item.get("id") or item.get("ticketId")
            raw_code = (item.get("code") or "").strip()
            t_type = (item.get("type") or "SG").upper()
            if t_type not in TICKET_TYPES:
                t_type = "SG"

            ticket = None
            if raw_id and raw_id in id_alias_map:
                ticket = id_alias_map[raw_id]
            elif raw_id:
                ticket = Ticket.query.get(raw_id)
            if not ticket and raw_code:
                ticket = Ticket.query.filter_by(code=raw_code).first()

            if not ticket:
                issued_dt = parse_iso_dt(item.get("issuedAt")) or now
                date_key = item.get("dateKey") or get_date_key(issued_dt)
                seq = int(item.get("sequence") or 0)
                code = raw_code
                if not code or seq <= 0 or Ticket.query.filter_by(code=code).first():
                    max_seq = (
                        db.session.query(func.max(Ticket.sequence))
                        .filter(Ticket.date_key == date_key, Ticket.type == t_type)
                        .scalar()
                    ) or 0
                    seq = max_seq + 1
                    code = build_ticket_code(t_type, seq, issued_dt)
                ticket = Ticket(
                    id=raw_id or f"tkt-{uuid.uuid4().hex[:12]}",
                    code=code,
                    type=t_type,
                    sequence=seq,
                    date_key=date_key,
                    status=TICKET_STATES["AGUARDANDO"],
                    issued_at=issued_dt,
                    discarded=False,
                    reconciled_from_outage=True,
                    state_history=[TICKET_STATES["EMITIDA"], TICKET_STATES["AGUARDANDO"]],
                )
                db.session.add(ticket)
                db.session.flush()

            offline_status = item.get("status") or TICKET_STATES["CHAMADA"]
            first_called_dt = parse_iso_dt(item.get("firstCalledAt")) or now
            second_called_dt = parse_iso_dt(item.get("secondCalledAt"))
            started_dt = parse_iso_dt(item.get("startedAt"))
            finished_dt = parse_iso_dt(item.get("finishedAt"))
            desk_num = _ensure_valid_desk(item.get("deskNumber") or 1)
            att_id = _ensure_valid_attendant_id(
                item.get("attendantId") or (actor_user.id if actor_user else None)
            )
            att_name = (
                item.get("attendantName")
                or (actor_user.name if actor_user else None)
                or "Atendente (Contingência)"
            )

            history = list(ticket.state_history or [TICKET_STATES["EMITIDA"], TICKET_STATES["AGUARDANDO"]])
            for st in (item.get("stateHistory") or []):
                if st not in history:
                    history.append(st)
            if TICKET_STATES["CHAMADA"] not in history:
                history.append(TICKET_STATES["CHAMADA"])

            ticket.first_called_at = ticket.first_called_at or first_called_dt
            if second_called_dt:
                ticket.second_called_at = second_called_dt
            ticket.desk_number = desk_num
            ticket.attendant_id = att_id
            ticket.attendant_name = att_name
            ticket.reconciled_from_outage = True

            if offline_status == TICKET_STATES["NAO_COMPARECEU"]:
                ticket.status = TICKET_STATES["NAO_COMPARECEU"]
                ticket.started_at = None
                ticket.finished_at = None
                ticket.duration_seconds = None
                if TICKET_STATES["NAO_COMPARECEU"] not in history:
                    history.append(TICKET_STATES["NAO_COMPARECEU"])
            else:
                effective_start = started_dt or first_called_dt
                effective_finish = finished_dt or now
                duration_sec = item.get("durationSeconds")
                if duration_sec is None:
                    duration_sec = max(1, int((effective_finish - effective_start).total_seconds()))

                ticket.status = TICKET_STATES["ATENDIDA"]
                ticket.started_at = effective_start
                ticket.finished_at = effective_finish
                ticket.duration_seconds = int(duration_sec)
                if TICKET_STATES["EM_ATENDIMENTO"] not in history:
                    history.append(TICKET_STATES["EM_ATENDIMENTO"])
                if TICKET_STATES["ATENDIDA"] not in history:
                    history.append(TICKET_STATES["ATENDIDA"])

            ticket.state_history = history
            _record_call_event(
                ticket,
                is_last_call=bool(second_called_dt and offline_status == TICKET_STATES["NAO_COMPARECEU"]),
                called_at=second_called_dt or first_called_dt,
            )

            if ticket.code not in removed_codes:
                removed_codes.append(ticket.code)

        if last_priority in TICKET_TYPES:
            set_setting("last_called_priority", last_priority)

        reconciliation = OutageReconciliation(
            id=f"rec-{uuid.uuid4().hex[:12]}",
            batch_id=batch_id,
            reconciled_at=now,
            outage_started_at=outage_started_at,
            emitted_synced_count=emitted_synced,
            removed_from_queue_count=len(removed_codes),
            removed_ticket_codes=removed_codes,
            actor_name=actor_user.name if actor_user else payload.get("actorName") or "Sistema (Reconciliação)",
        )
        db.session.add(reconciliation)
        db.session.commit()

        return {
            "alreadyReconciled": False,
            "reconciliation": reconciliation.to_dict(),
        }


def get_reconciliation_logs(limit: int = 20) -> list[dict]:
    rows = (
        OutageReconciliation.query.order_by(OutageReconciliation.reconciled_at.desc())
        .limit(limit)
        .all()
    )
    return [r.to_dict() for r in rows]


def get_access_logs(limit: int = 50) -> list[dict]:
    rows = AccessLog.query.order_by(AccessLog.timestamp.desc()).limit(limit).all()
    return [r.to_dict() for r in rows]


def _filter_by_period(tickets: list[Ticket], period: str) -> list[Ticket]:
    clean_period = validate_period(period)
    ref = utc_now()
    if clean_period == "monthly":
        return [
            t for t in tickets
            if t.issued_at and t.issued_at.year == ref.year and t.issued_at.month == ref.month
        ]
    return [
        t for t in tickets
        if t.issued_at
        and t.issued_at.year == ref.year
        and t.issued_at.month == ref.month
        and t.issued_at.day == ref.day
    ]


def build_summary_report(period: str = "daily") -> dict:
    try:
        clean_period = validate_period(period)
    except ValueError as exc:
        raise BusinessError(str(exc), 400, "INVALID_PERIOD")

    all_tickets = Ticket.query.all()
    scoped = _filter_by_period(all_tickets, clean_period)

    total_issued = len(scoped)
    attended = [t for t in scoped if t.status == TICKET_STATES["ATENDIDA"]]
    no_show = [t for t in scoped if t.status == TICKET_STATES["NAO_COMPARECEU"]]
    discarded = [t for t in scoped if t.discarded]
    total_attended = len(attended)

    attendance_rate = (total_attended / total_issued * 100.0) if total_issued > 0 else 0.0
    abandonment_rate = (len(no_show) / total_issued * 100.0) if total_issued > 0 else 0.0

    avg_all_sec = (
        sum(t.duration_seconds or 0 for t in attended) / total_attended
        if total_attended > 0
        else 0.0
    )

    # Indicador de Tempo Médio de Espera (TME = 1ª chamada - emissão) — Edital 5.6
    wait_samples = [t.wait_seconds for t in scoped if t.wait_seconds is not None]
    avg_wait_sec = (sum(wait_samples) / len(wait_samples)) if wait_samples else 0.0

    by_type = []
    for code in ("SP", "SE", "SG"):
        meta = TICKET_TYPES[code]
        issued_list = [t for t in scoped if t.type == code]
        attended_list = [t for t in issued_list if t.status == TICKET_STATES["ATENDIDA"]]
        avg_sec = (
            sum(t.duration_seconds or 0 for t in attended_list) / len(attended_list)
            if attended_list
            else 0.0
        )
        type_waits = [t.wait_seconds for t in issued_list if t.wait_seconds is not None]
        avg_type_wait = (sum(type_waits) / len(type_waits)) if type_waits else 0.0

        target_sec = meta["targetMinutes"] * 60
        within_sla = True if avg_sec == 0 else avg_sec <= target_sec * 1.35

        by_type.append({
            "type": code,
            "label": meta["label"],
            "varianceLabel": meta["varianceLabel"],
            "issued": len(issued_list),
            "attended": len(attended_list),
            "avgSeconds": round(avg_sec, 1),
            "avgWaitSeconds": round(avg_type_wait, 1),
            "withinSla": within_sla,
        })

    # Desempenho por Atendente (AA)
    attendant_map = {}
    for t in attended:
        name = t.attendant_name or "Não identificado"
        if name not in attendant_map:
            attendant_map[name] = {"name": name, "count": 0, "totalSec": 0}
        attendant_map[name]["count"] += 1
        attendant_map[name]["totalSec"] += t.duration_seconds or 0

    attendant_perf = sorted(
        [
            {
                "name": item["name"],
                "count": item["count"],
                "avgSec": round(item["totalSec"] / item["count"], 1) if item["count"] else 0.0,
            }
            for item in attendant_map.values()
        ],
        key=lambda x: x["count"],
        reverse=True,
    )

    # Desempenho por Guichê (Edital 5.6: atendimentos por guichê/atendente)
    desk_map = {}
    for t in attended:
        if t.desk_number is None:
            continue
        num = int(t.desk_number)
        if num not in desk_map:
            desk_map[num] = {"deskNumber": num, "label": f"Guichê {num:02d}", "count": 0, "totalSec": 0}
        desk_map[num]["count"] += 1
        desk_map[num]["totalSec"] += t.duration_seconds or 0

    desk_perf = sorted(
        [
            {
                "deskNumber": item["deskNumber"],
                "label": item["label"],
                "count": item["count"],
                "avgSec": round(item["totalSec"] / item["count"], 1) if item["count"] else 0.0,
            }
            for item in desk_map.values()
        ],
        key=lambda x: x["deskNumber"],
    )

    return {
        "period": clean_period,
        "totalIssued": total_issued,
        "totalAttended": total_attended,
        "noShowCount": len(no_show),
        "discardedCount": len(discarded),
        "attendanceRate": round(attendance_rate, 1),
        "abandonmentRate": round(abandonment_rate, 1),
        "avgAllSeconds": round(avg_all_sec, 1),
        "avgWaitSeconds": round(avg_wait_sec, 1),
        "byType": by_type,
        "attendantPerformance": attendant_perf,
        "deskPerformance": desk_perf,
    }


def build_tm_report(period: str = "daily") -> dict:
    summary = build_summary_report(period)
    return {
        "period": summary["period"],
        "overallAvgServiceSeconds": summary["avgAllSeconds"],
        "overallAvgWaitSeconds": summary["avgWaitSeconds"],
        "byPriority": [
            {
                "type": row["type"],
                "label": row["label"],
                "reference": row["varianceLabel"],
                "attendedCount": row["attended"],
                "avgServiceSeconds": row["avgSeconds"],
                "avgWaitSeconds": row["avgWaitSeconds"],
                "withinSla": row["withinSla"],
            }
            for row in summary["byType"]
        ],
    }


def build_performance_report(period: str = "daily") -> dict:
    summary = build_summary_report(period)
    return {
        "period": summary["period"],
        "avgWaitSeconds": summary["avgWaitSeconds"],
        "avgServiceSeconds": summary["avgAllSeconds"],
        "attendanceRatePercent": summary["attendanceRate"],
        "noShowRatePercent": summary["abandonmentRate"],
        "byDesk": summary["deskPerformance"],
        "byAttendant": summary["attendantPerformance"],
    }


def build_detailed_report(period: str = "daily", ticket_type: str = "ALL", query: str = "") -> list[dict]:
    try:
        clean_period = validate_period(period)
    except ValueError as exc:
        raise BusinessError(str(exc), 400, "INVALID_PERIOD")

    all_tickets = Ticket.query.order_by(Ticket.issued_at.desc()).all()
    scoped = _filter_by_period(all_tickets, clean_period)
    q = (query or "").strip().lower()

    rows = []
    for t in scoped:
        if ticket_type != "ALL" and t.type != ticket_type:
            continue
        if q and q not in t.code.lower() and q not in (t.attendant_name or "").lower():
            continue

        is_attended = t.status == TICKET_STATES["ATENDIDA"]
        d = t.to_dict()
        d["reportAttendedAt"] = d["startedAt"] if is_attended else None
        d["reportDeskLabel"] = (
            f"Guichê {t.desk_number:02d}" if is_attended and t.desk_number else ""
        )
        rows.append(d)

    return rows


def build_audit_report(period: str = "daily") -> list[dict]:
    try:
        clean_period = validate_period(period)
    except ValueError as exc:
        raise BusinessError(str(exc), 400, "INVALID_PERIOD")

    all_tickets = Ticket.query.filter(Ticket.first_called_at.isnot(None)).order_by(
        Ticket.first_called_at.desc()
    ).all()
    scoped = _filter_by_period(all_tickets, clean_period)
    return [t.to_dict() for t in scoped]
