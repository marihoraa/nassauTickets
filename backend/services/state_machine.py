"""
Máquina de Estados Oficial das Senhas — nassauTickets
Estados:
  EMITIDA -> AGUARDANDO -> CHAMADA -> CHAMADA_NOVAMENTE -> EM_ATENDIMENTO -> ATENDIDA
                                   \-> EM_ATENDIMENTO -> ATENDIDA
                                                        \-> NÃO_COMPARECEU (após 2 chamadas)
"""

from services.rules import TICKET_STATES

ALL_STATES = tuple(TICKET_STATES.values())

ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    TICKET_STATES["EMITIDA"]: {
        TICKET_STATES["AGUARDANDO"],
    },
    TICKET_STATES["AGUARDANDO"]: {
        TICKET_STATES["CHAMADA"],
    },
    TICKET_STATES["CHAMADA"]: {
        TICKET_STATES["CHAMADA_NOVAMENTE"],
        TICKET_STATES["EM_ATENDIMENTO"],
    },
    TICKET_STATES["CHAMADA_NOVAMENTE"]: {
        TICKET_STATES["EM_ATENDIMENTO"],
        TICKET_STATES["NAO_COMPARECEU"],
    },
    TICKET_STATES["EM_ATENDIMENTO"]: {
        TICKET_STATES["ATENDIDA"],
    },
    TICKET_STATES["ATENDIDA"]: set(),
    TICKET_STATES["NAO_COMPARECEU"]: set(),
}

TERMINAL_STATES = {
    TICKET_STATES["ATENDIDA"],
    TICKET_STATES["NAO_COMPARECEU"],
}


class InvalidStateTransitionError(Exception):
    def __init__(self, current_state: str, target_state: str, reason: str | None = None):
        allowed = sorted(ALLOWED_TRANSITIONS.get(current_state, set()))
        allowed_txt = ", ".join(allowed) if allowed else "nenhuma (estado terminal)"
        msg = reason or (
            f"Transição de estado inválida: '{current_state}' -> '{target_state}'. "
            f"Transições permitidas a partir de '{current_state}': {allowed_txt}."
        )
        super().__init__(msg)
        self.message = msg
        self.current_state = current_state
        self.target_state = target_state
        self.allowed_states = allowed


def can_transition(current_state: str, target_state: str) -> bool:
    return target_state in ALLOWED_TRANSITIONS.get(current_state, set())


def validate_transition(current_state: str, target_state: str, custom_reason: str | None = None) -> None:
    if not can_transition(current_state, target_state):
        raise InvalidStateTransitionError(current_state, target_state, reason=custom_reason)
