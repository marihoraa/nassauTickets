import re

EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")


def validate_email(email: str) -> str:
    cleaned = (email or "").strip().lower()
    if not cleaned or len(cleaned) > 160 or not EMAIL_RE.match(cleaned):
        raise ValueError("E-mail institucional em formato inválido.")
    return cleaned


def validate_name(name: str) -> str:
    cleaned = (name or "").strip()
    if len(cleaned) < 2 or len(cleaned) > 120:
        raise ValueError("O nome deve ter entre 2 e 120 caracteres.")
    return cleaned


def validate_password(password: str, min_len: int = 6) -> str:
    raw = (password or "").strip()
    if len(raw) < min_len or len(raw) > 128:
        raise ValueError(f"A senha deve conter entre {min_len} e 128 caracteres.")
    return raw


def validate_desk_number(raw_desk) -> int:
    try:
        num = int(raw_desk)
    except (TypeError, ValueError):
        raise ValueError("Número do guichê inválido.")
    if num < 1 or num > 99:
        raise ValueError("Número do guichê deve estar entre 1 e 99.")
    return num


def validate_period(period: str) -> str:
    cleaned = (period or "daily").strip().lower()
    if cleaned not in ("daily", "monthly"):
        raise ValueError("Período inválido. Utilize 'daily' ou 'monthly'.")
    return cleaned
