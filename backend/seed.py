from datetime import timedelta
from models import CallEvent, Desk, IdempotencyRecord, OutageReconciliation, SystemSetting, Ticket, User, db, utc_now
from services.auth_service import hash_password
from services.rules import TICKET_STATES, build_ticket_code, get_date_key


def seed_database(force_reset: bool = False):
    if force_reset:
        CallEvent.query.delete()
        IdempotencyRecord.query.delete()
        OutageReconciliation.query.delete()
        Ticket.query.delete()
        Desk.query.delete()
        User.query.delete()
        SystemSetting.query.delete()
        db.session.commit()

    if User.query.count() > 0:
        return

    users = [
        User(
            id="usr-gestor-1",
            name="Mariana Costa",
            email="gestor@nassautickets.com",
            password_hash=hash_password("gestor123"),
            role="GESTOR",
            active=True,
        ),
        User(
            id="usr-aa-1",
            name="Ana Paula Silva",
            email="ana.silva@nassautickets.com",
            password_hash=hash_password("atendente123"),
            role="ATENDENTE",
            active=True,
        ),
        User(
            id="usr-aa-2",
            name="Carlos Eduardo Lima",
            email="carlos.lima@nassautickets.com",
            password_hash=hash_password("atendente123"),
            role="ATENDENTE",
            active=True,
        ),
    ]
    db.session.add_all(users)

    desks = [
        Desk(number=1, label="Guichê 01", active=True),
        Desk(number=2, label="Guichê 02", active=True),
        Desk(number=3, label="Guichê 03", active=True),
        Desk(number=4, label="Guichê 04", active=True),
    ]
    db.session.add_all(desks)
    db.session.flush()

    now = utc_now()
    seq_tracker = {}

    def next_seq(dt, ttype):
        key = f"{get_date_key(dt)}_{ttype}"
        seq_tracker[key] = seq_tracker.get(key, 0) + 1
        return seq_tracker[key]

    attendants = [
        ("usr-aa-1", "Ana Paula Silva"),
        ("usr-aa-2", "Carlos Eduardo Lima"),
        ("usr-gestor-1", "Mariana Costa"),
    ]

    # 1) Histórico de dias anteriores do mês atual
    monthly_blueprint = [
        (6, "SP", 840, 1, True),
        (6, "SE", 65, 2, True),
        (6, "SG", 310, 3, True),
        (5, "SP", 1020, 2, True),
        (5, "SG", 260, 1, True),
        (5, "SE", 58, 4, True),
        (4, "SP", 780, 3, False),
        (4, "SG", 380, 1, True),
        (3, "SE", 295, 2, True),
        (3, "SP", 910, 4, True),
        (2, "SG", 290, 3, True),
        (1, "SP", 895, 1, True),
        (1, "SE", 62, 2, True),
        (1, "SG", 340, 4, True),
    ]

    for idx, (days_ago, ttype, dur, desk_num, attended) in enumerate(monthly_blueprint):
        target_day = max(1, now.day - days_ago)
        base_dt = now.replace(day=target_day, hour=8 + (idx % 7), minute=10 + ((idx * 7) % 45), second=0, microsecond=0)
        if base_dt.day == now.day:
            continue

        seq = next_seq(base_dt, ttype)
        code = build_ticket_code(ttype, seq, base_dt)
        aa_id, aa_name = attendants[idx % len(attendants)]
        first_call = base_dt + timedelta(minutes=4)
        second_call = first_call + timedelta(seconds=90) if not attended else None
        started = first_call + timedelta(seconds=30) if attended else None
        finished = started + timedelta(seconds=dur) if attended else None

        db.session.add(
            Ticket(
                id=f"seed-m-{idx}",
                code=code,
                type=ttype,
                sequence=seq,
                date_key=get_date_key(base_dt),
                status=TICKET_STATES["ATENDIDA"] if attended else TICKET_STATES["NAO_COMPARECEU"],
                issued_at=base_dt,
                first_called_at=first_call,
                second_called_at=second_call,
                started_at=started,
                finished_at=finished,
                duration_seconds=dur if attended else None,
                desk_number=desk_num,
                attendant_id=aa_id,
                attendant_name=aa_name,
                discarded=False,
                state_history=(
                    ["EMITIDA", "AGUARDANDO", "CHAMADA", "EM_ATENDIMENTO", "ATENDIDA"]
                    if attended
                    else ["EMITIDA", "AGUARDANDO", "CHAMADA", "CHAMADA_NOVAMENTE", "NÃO_COMPARECEU"]
                ),
            )
        )

    # 2) Movimentação de hoje
    today_completed = [
        (110, "SP", 870, 1, True, False),
        (95, "SE", 64, 2, True, False),
        (84, "SP", 960, 3, True, False),
        (70, "SG", 285, 1, True, True),
        (55, "SP", 790, 4, True, False),
        (42, "SE", 58, 2, False, True),
        (32, "SG", 325, 1, True, False),
        (20, "SP", 915, 3, True, False),
        (12, "SE", 70, 2, True, False),
    ]

    recent_events = []
    for idx, (mins_ago, ttype, dur, desk_num, attended, recall) in enumerate(today_completed):
        issued = now - timedelta(minutes=mins_ago)
        seq = next_seq(issued, ttype)
        code = build_ticket_code(ttype, seq, issued)
        aa_id, aa_name = attendants[idx % len(attendants)]
        first_call = issued + timedelta(minutes=2)
        second_call = first_call + timedelta(seconds=75) if recall else None
        ref_call = second_call or first_call
        started = ref_call + timedelta(seconds=25) if attended else None
        finished = started + timedelta(seconds=dur) if attended else None

        history = ["EMITIDA", "AGUARDANDO", "CHAMADA"]
        if recall:
            history.append("CHAMADA_NOVAMENTE")
        if attended:
            history.extend(["EM_ATENDIMENTO", "ATENDIDA"])
        else:
            history.append("NÃO_COMPARECEU")

        tkt = Ticket(
            id=f"seed-d-{idx}",
            code=code,
            type=ttype,
            sequence=seq,
            date_key=get_date_key(issued),
            status=TICKET_STATES["ATENDIDA"] if attended else TICKET_STATES["NAO_COMPARECEU"],
            issued_at=issued,
            first_called_at=first_call,
            second_called_at=second_call,
            started_at=started,
            finished_at=finished,
            duration_seconds=dur if attended else None,
            desk_number=desk_num,
            attendant_id=aa_id,
            attendant_name=aa_name,
            discarded=False,
            state_history=history,
        )
        db.session.add(tkt)
        recent_events.append(
            CallEvent(
                event_id=f"evt-seed-{idx}",
                ticket_id=tkt.id,
                code=tkt.code,
                type=tkt.type,
                sequence=tkt.sequence,
                desk_number=desk_num,
                attendant_name=aa_name,
                called_at=ref_call,
                is_last_call=bool(recall and not attended),
            )
        )

    # Salva apenas os 5 mais recentes no painel
    for ev in recent_events[-5:]:
        db.session.add(ev)

    # 3) Fila aguardando atendimento agora
    waiting_queue = [
        (8, "SP"),
        (6, "SG"),
        (5, "SE"),
        (3, "SP"),
        (2, "SG"),
    ]
    for idx, (mins_ago, ttype) in enumerate(waiting_queue):
        issued = now - timedelta(minutes=mins_ago)
        seq = next_seq(issued, ttype)
        code = build_ticket_code(ttype, seq, issued)
        db.session.add(
            Ticket(
                id=f"seed-w-{idx}",
                code=code,
                type=ttype,
                sequence=seq,
                date_key=get_date_key(issued),
                status=TICKET_STATES["AGUARDANDO"],
                issued_at=issued,
                discarded=False,
                state_history=["EMITIDA", "AGUARDANDO"],
            )
        )

    db.session.add_all([
        SystemSetting(key="shift_mode", value="simulated_open"),
        SystemSetting(key="last_called_priority", value="SE"),
        SystemSetting(key="simulate_outage", value="false"),
    ])
    db.session.commit()
