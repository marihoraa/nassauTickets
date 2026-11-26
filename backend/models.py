from datetime import datetime, timezone
from flask_sqlalchemy import SQLAlchemy
from services.simulation_service import build_audio_announcement_payload

db = SQLAlchemy()


def utc_now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def iso_z(dt):
    if dt is None:
        return None
    return dt.isoformat() + "Z"


def parse_iso_dt(value):
    if not value:
        return None
    if isinstance(value, datetime):
        return value.replace(tzinfo=None)
    try:
        cleaned = str(value).strip().replace("Z", "+00:00")
        dt = datetime.fromisoformat(cleaned)
        if dt.tzinfo is not None:
            dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
        return dt
    except Exception:
        return None


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.String(64), primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(160), nullable=False, unique=True, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default="ATENDENTE")  # ATENDENTE | GESTOR
    active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utc_now)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "role": self.role,
            "active": self.active,
            "createdAt": iso_z(self.created_at),
        }


class Desk(db.Model):
    __tablename__ = "desks"

    number = db.Column(db.Integer, primary_key=True)
    label = db.Column(db.String(60), nullable=False)
    active = db.Column(db.Boolean, nullable=False, default=True)

    def to_dict(self):
        return {
            "number": self.number,
            "label": self.label,
            "active": self.active,
        }


class Ticket(db.Model):
    __tablename__ = "tickets"

    id = db.Column(db.String(64), primary_key=True)
    code = db.Column(db.String(24), nullable=False, unique=True, index=True)
    type = db.Column(db.String(4), nullable=False, index=True)  # SP | SE | SG
    sequence = db.Column(db.Integer, nullable=False)
    date_key = db.Column(db.String(6), nullable=False, index=True)
    status = db.Column(db.String(32), nullable=False, default="AGUARDANDO", index=True)

    issued_at = db.Column(db.DateTime, nullable=False, default=utc_now)
    first_called_at = db.Column(db.DateTime, nullable=True)
    second_called_at = db.Column(db.DateTime, nullable=True)
    started_at = db.Column(db.DateTime, nullable=True)
    finished_at = db.Column(db.DateTime, nullable=True)
    duration_seconds = db.Column(db.Integer, nullable=True)

    desk_number = db.Column(db.Integer, db.ForeignKey("desks.number"), nullable=True, index=True)
    attendant_id = db.Column(db.String(64), db.ForeignKey("users.id"), nullable=True)
    attendant_name = db.Column(db.String(120), nullable=True)

    discarded = db.Column(db.Boolean, nullable=False, default=False)
    discarded_at = db.Column(db.DateTime, nullable=True)
    reconciled_from_outage = db.Column(db.Boolean, nullable=False, default=False)
    state_history = db.Column(db.JSON, nullable=False, default=list)

    @property
    def wait_seconds(self):
        if self.issued_at and self.first_called_at:
            return max(0, int((self.first_called_at - self.issued_at).total_seconds()))
        return None

    def to_dict(self):
        return {
            "id": self.id,
            "code": self.code,
            "type": self.type,
            "sequence": self.sequence,
            "dateKey": self.date_key,
            "status": self.status,
            "issuedAt": iso_z(self.issued_at),
            "firstCalledAt": iso_z(self.first_called_at),
            "secondCalledAt": iso_z(self.second_called_at),
            "startedAt": iso_z(self.started_at),
            "finishedAt": iso_z(self.finished_at),
            "durationSeconds": self.duration_seconds,
            "waitSeconds": self.wait_seconds,
            "deskNumber": self.desk_number,
            "attendantId": self.attendant_id,
            "attendantName": self.attendant_name,
            "discarded": self.discarded,
            "discardedAt": iso_z(self.discarded_at),
            "reconciledFromOutage": bool(self.reconciled_from_outage),
            "stateHistory": self.state_history or [],
        }


class CallEvent(db.Model):
    __tablename__ = "call_events"

    event_id = db.Column(db.String(64), primary_key=True)
    ticket_id = db.Column(db.String(64), db.ForeignKey("tickets.id"), nullable=False, index=True)
    code = db.Column(db.String(24), nullable=False)
    type = db.Column(db.String(4), nullable=False)
    sequence = db.Column(db.Integer, nullable=False)
    desk_number = db.Column(db.Integer, nullable=False)
    attendant_name = db.Column(db.String(120), nullable=False)
    called_at = db.Column(db.DateTime, nullable=False, default=utc_now, index=True)
    is_last_call = db.Column(db.Boolean, nullable=False, default=False)

    def to_dict(self):
        return {
            "eventId": self.event_id,
            "ticketId": self.ticket_id,
            "code": self.code,
            "type": self.type,
            "sequence": self.sequence,
            "deskNumber": self.desk_number,
            "attendantName": self.attendant_name,
            "calledAt": iso_z(self.called_at),
            "isLastCall": self.is_last_call,
            "audioAnnouncement": build_audio_announcement_payload(
                ticket_type=self.type,
                sequence=self.sequence,
                desk_number=self.desk_number,
                is_last_call=self.is_last_call,
            ),
        }


class SystemSetting(db.Model):
    __tablename__ = "system_settings"

    key = db.Column(db.String(64), primary_key=True)
    value = db.Column(db.String(255), nullable=False)
    updated_at = db.Column(db.DateTime, nullable=False, default=utc_now, onupdate=utc_now)


class IdempotencyRecord(db.Model):
    __tablename__ = "idempotency_records"

    idempotency_key = db.Column(db.String(128), primary_key=True)
    response_json = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=utc_now)


class OutageReconciliation(db.Model):
    __tablename__ = "outage_reconciliations"

    id = db.Column(db.String(64), primary_key=True)
    batch_id = db.Column(db.String(128), nullable=False, unique=True, index=True)
    reconciled_at = db.Column(db.DateTime, nullable=False, default=utc_now, index=True)
    outage_started_at = db.Column(db.DateTime, nullable=True)
    emitted_synced_count = db.Column(db.Integer, nullable=False, default=0)
    removed_from_queue_count = db.Column(db.Integer, nullable=False, default=0)
    removed_ticket_codes = db.Column(db.JSON, nullable=False, default=list)
    actor_name = db.Column(db.String(120), nullable=True)

    def to_dict(self):
        return {
            "id": self.id,
            "batchId": self.batch_id,
            "reconciledAt": iso_z(self.reconciled_at),
            "outageStartedAt": iso_z(self.outage_started_at),
            "emittedSyncedCount": self.emitted_synced_count,
            "removedFromQueueCount": self.removed_from_queue_count,
            "removedTicketCodes": self.removed_ticket_codes or [],
            "actorName": self.actor_name or "Sistema (Reconciliação Automática)",
        }


class AccessLog(db.Model):
    """Log de auditoria de acessos administrativos (LGPD — sem dados pessoais de pacientes)."""
    __tablename__ = "access_logs"

    id = db.Column(db.String(64), primary_key=True)
    timestamp = db.Column(db.DateTime, nullable=False, default=utc_now, index=True)
    request_id = db.Column(db.String(64), nullable=True)
    user_id = db.Column(db.String(64), nullable=True, index=True)
    user_role = db.Column(db.String(24), nullable=True)
    method = db.Column(db.String(10), nullable=False)
    path = db.Column(db.String(255), nullable=False)
    status_code = db.Column(db.Integer, nullable=False)
    client_ip = db.Column(db.String(64), nullable=True)
    latency_ms = db.Column(db.Integer, nullable=True)

    def to_dict(self):
        return {
            "id": self.id,
            "timestamp": iso_z(self.timestamp),
            "requestId": self.request_id,
            "userId": self.user_id,
            "userRole": self.user_role,
            "method": self.method,
            "path": self.path,
            "statusCode": self.status_code,
            "clientIp": self.client_ip,
            "latencyMs": self.latency_ms,
        }
