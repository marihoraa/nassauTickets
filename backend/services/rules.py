from datetime import datetime

TICKET_TYPES = {
    "SP": {
        "code": "SP",
        "label": "Senha Prioritária",
        "shortLabel": "Prioritária",
        "targetMinutes": 15,
        "varianceLabel": "15 min (± 5 min)",
    },
    "SE": {
        "code": "SE",
        "label": "Retirada de Exames",
        "shortLabel": "Exames",
        "targetMinutes": 2,
        "varianceLabel": "< 2 min (1 min em 95% / 5 min em 5%)",
    },
    "SG": {
        "code": "SG",
        "label": "Senha Geral",
        "shortLabel": "Geral",
        "targetMinutes": 5,
        "varianceLabel": "5 min (± 3 min)",
    },
}

TICKET_STATES = {
    "EMITIDA": "EMITIDA",
    "AGUARDANDO": "AGUARDANDO",
    "CHAMADA": "CHAMADA",
    "CHAMADA_NOVAMENTE": "CHAMADA_NOVAMENTE",
    "EM_ATENDIMENTO": "EM_ATENDIMENTO",
    "ATENDIDA": "ATENDIDA",
    "NAO_COMPARECEU": "NÃO_COMPARECEU",
}

ACTIVE_DESK_STATES = (
    TICKET_STATES["CHAMADA"],
    TICKET_STATES["CHAMADA_NOVAMENTE"],
    TICKET_STATES["EM_ATENDIMENTO"],
)

BUSINESS_OPEN_HOUR = 7
BUSINESS_CLOSE_HOUR = 17


def get_date_key(dt: datetime | None = None) -> str:
    ref = dt or datetime.now()
    return ref.strftime("%y%m%d")


def build_ticket_code(ticket_type: str, sequence: int, dt: datetime | None = None) -> str:
    if ticket_type not in TICKET_TYPES:
        raise ValueError(f"Tipo de senha inválido: {ticket_type}")
    return f"{get_date_key(dt)}-{ticket_type}{sequence:03d}"


def is_within_business_hours(shift_mode: str = "simulated_open", now: datetime | None = None) -> bool:
    if shift_mode == "simulated_open":
        return True
    if shift_mode == "simulated_closed":
        return False
    ref = now or datetime.now()
    return BUSINESS_OPEN_HOUR <= ref.hour < BUSINESS_CLOSE_HOUR


def get_priority_order(last_called_priority: str | None) -> list[str]:
    """
    Retorna a ordem de prioridade conforme o diagrama oficial:
    [SP] -> [SE|SG] -> [SP] -> [SE|SG]
    """
    if last_called_priority == "SP":
        return ["SE", "SG", "SP"]
    return ["SP", "SE", "SG"]


def get_expected_next_cycle_slot(last_called_priority: str | None) -> str:
    if last_called_priority == "SP":
        return "Próximo slot do ciclo: SE (Retirada de Exames) ou SG (Geral)"
    return "Próximo slot do ciclo: SP (Prioritária)"
