"""
Motor Estatístico de Simulação de Atendimento — nassauTickets
Regras exatas da especificação do laboratório (item 5.1 do Edital):
  - SP (Prioritária): TM = 15 min (± 5 min, distribuição uniforme 10..20 min)
  - SG (Geral): TM = 5 min (± 3 min, distribuição uniforme 2..8 min)
  - SE (Retirada de Exames): 1 min em 95% dos SA e 5 min em 5% dos SA
  - Taxa histórica de não comparecimento / abandono: ~5% das senhas emitidas
"""

import random


def sample_simulated_duration_seconds(ticket_type: str, rng: random.Random | None = None) -> int:
    r = rng or random
    if ticket_type == "SP":
        # 15 min ± 5 min em igual distribuição -> 600s a 1200s
        return int(round(r.uniform(10 * 60, 20 * 60)))
    if ticket_type == "SG":
        # 5 min ± 3 min em igual distribuição -> 120s a 480s
        return int(round(r.uniform(2 * 60, 8 * 60)))
    if ticket_type == "SE":
        # 1 min em 95% dos casos e 5 min em 5% dos casos
        if r.random() < 0.95:
            return 60
        return 300
    raise ValueError(f"Tipo de senha inválido para simulação de TM: {ticket_type}")


def should_simulate_no_show(rng: random.Random | None = None, rate: float = 0.05) -> bool:
    """Retorna True com probabilidade de 5% (histórico de senhas não atendidas pelo AC)."""
    r = rng or random
    return r.random() < rate


def build_audio_announcement_payload(
    ticket_type: str,
    sequence: int,
    desk_number: int,
    is_last_call: bool = False,
) -> dict:
    """
    Fornece os dados estruturados necessários para o front end sintetizar o áudio
    da chamada (item 5.7 do Edital: prioridade, sequencial, guichê e indicação de 'última chamada').
    """
    names = {
        "SP": "Senha Prioritária",
        "SE": "Senha para Retirada de Exames",
        "SG": "Senha Geral",
    }
    label = names.get(ticket_type, "Senha")
    seq_padded = f"{int(sequence):03d}"
    desk_padded = f"{int(desk_number):02d}"
    prefix = "Última chamada. " if is_last_call else ""
    text = f"{prefix}{label}, número {seq_padded}, comparecer ao guichê {desk_padded}."
    return {
        "priority": ticket_type,
        "priorityLabel": label,
        "sequence": seq_padded,
        "deskNumber": int(desk_number),
        "deskLabel": f"Guichê {desk_padded}",
        "isLastCall": bool(is_last_call),
        "prefix": "Última chamada" if is_last_call else None,
        "text": text,
    }
