#!/usr/bin/env python3
"""
nassauTickets — Inicializador Unificado (Backend Python + Frontend React Native)

Uso a partir da raiz do repositório:
  python start.py            -> Sobe API Python (porta 5000) + Frontend Expo Web
  python start.py --mobile   -> Sobe API Python (porta 5000) + Frontend Expo Go (QR Code)
  python start.py --setup    -> Cria .venv, instala dependências Python/Node e sobe tudo
"""

import os
import shutil
import signal
import subprocess
import sys
import threading
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"
HEALTH_URL = "http://127.0.0.1:5000/api/health"
IS_WINDOWS = os.name == "nt"


def log(tag: str, msg: str) -> None:
    print(f"[{tag}] {msg}", flush=True)


def ensure_env_file(folder: Path) -> None:
    env_file = folder / ".env"
    example_file = folder / ".env.example"
    if not env_file.exists() and example_file.exists():
        shutil.copyfile(example_file, env_file)
        log("SETUP", f"Arquivo {env_file.relative_to(ROOT)} criado a partir de .env.example")


def resolve_backend_python(force_setup: bool) -> str:
    venv_dir = BACKEND_DIR / ".venv"
    venv_python = (
        venv_dir / "Scripts" / "python.exe"
        if IS_WINDOWS
        else venv_dir / "bin" / "python"
    )

    if force_setup and not venv_python.exists():
        log("BACKEND", "Criando ambiente virtual em backend/.venv ...")
        subprocess.run([sys.executable, "-m", "venv", str(venv_dir)], check=True)

    if venv_python.exists():
        py_exec = str(venv_python)
    else:
        py_exec = sys.executable

    if force_setup:
        log("BACKEND", "Instalando dependências Python (requirements.txt)...")
        subprocess.run(
            [py_exec, "-m", "pip", "install", "-r", str(BACKEND_DIR / "requirements.txt")],
            check=True,
        )

    return py_exec


def resolve_npm() -> str:
    npm_cmd = shutil.which("npm.cmd" if IS_WINDOWS else "npm") or shutil.which("npm")
    if not npm_cmd:
        raise RuntimeError(
            "Node.js / npm não encontrado no PATH. Instale o Node.js LTS 22+ antes de continuar."
        )
    return npm_cmd


def ensure_frontend_deps(npm_cmd: str, force_setup: bool) -> None:
    node_modules = FRONTEND_DIR / "node_modules"
    if force_setup or not node_modules.exists():
        log("FRONTEND", "Instalando dependências React Native / Expo (npm install)...")
        subprocess.run([npm_cmd, "install"], cwd=str(FRONTEND_DIR), check=True)


def wait_for_backend(timeout_seconds: int = 12) -> bool:
    deadline = time.time() + timeout_seconds
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(HEALTH_URL, timeout=1.5) as resp:
                if resp.status == 200:
                    return True
        except Exception:
            time.sleep(0.5)
    return False


def stream_output(proc: subprocess.Popen, tag: str) -> None:
    if proc.stdout is None:
        return
    try:
        for line in iter(proc.stdout.readline, ""):
            if not line:
                break
            print(f"[{tag}] {line.rstrip()}", flush=True)
    except Exception:
        pass


def terminate_process(proc: subprocess.Popen | None, name: str) -> None:
    if proc is None or proc.poll() is not None:
        return
    log("SYSTEM", f"Encerrando {name}...")
    try:
        if IS_WINDOWS:
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        else:
            os.killpg(os.getpgid(proc.pid), signal.SIGTERM)
    except Exception:
        try:
            proc.terminate()
        except Exception:
            pass


def main() -> int:
    args = set(sys.argv[1:])
    mobile_mode = "--mobile" in args
    force_setup = "--setup" in args

    log("SYSTEM", "Iniciando nassauTickets (Backend Python + Frontend React Native)")
    ensure_env_file(BACKEND_DIR)
    ensure_env_file(FRONTEND_DIR)

    try:
        py_exec = resolve_backend_python(force_setup)
        npm_cmd = resolve_npm()
        ensure_frontend_deps(npm_cmd, force_setup)
    except Exception as exc:
        log("ERRO", str(exc))
        return 1

    backend_proc = None
    frontend_proc = None

    def handle_exit(*_):
        terminate_process(frontend_proc, "Frontend")
        terminate_process(backend_proc, "Backend")
        sys.exit(0)

    signal.signal(signal.SIGINT, handle_exit)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, handle_exit)

    popen_kwargs = {
        "stdout": subprocess.PIPE,
        "stderr": subprocess.STDOUT,
        "text": True,
        "bufsize": 1,
    }
    if not IS_WINDOWS:
        popen_kwargs["preexec_fn"] = os.setsid

    env_backend = os.environ.copy()
    env_backend["PYTHONUNBUFFERED"] = "1"
    env_backend["FLASK_DEBUG"] = "false"  # evita reloader duplicado em processo filho

    log("BACKEND", "Subindo servidor Flask em http://localhost:5000 ...")
    backend_proc = subprocess.Popen(
        [py_exec, "app.py"],
        cwd=str(BACKEND_DIR),
        env=env_backend,
        **popen_kwargs,
    )
    threading.Thread(
        target=stream_output, args=(backend_proc, "BACKEND"), daemon=True
    ).start()

    if wait_for_backend():
        log("BACKEND", "API Python pronta em http://localhost:5000/api/health")
    else:
        log(
            "BACKEND",
            "Aviso: a API ainda está inicializando ou falhou; verifique os logs acima.",
        )

    fe_script = "start" if mobile_mode else "dev"
    mode_label = "Expo Go (Mobile)" if mobile_mode else "Expo Web"
    log("FRONTEND", f"Subindo React Native ({mode_label}) via 'npm run {fe_script}'...")

    frontend_proc = subprocess.Popen(
        [npm_cmd, "run", fe_script],
        cwd=str(FRONTEND_DIR),
        **popen_kwargs,
    )
    threading.Thread(
        target=stream_output, args=(frontend_proc, "FRONTEND"), daemon=True
    ).start()

    log("SYSTEM", "Pressione Ctrl+C para encerrar ambos os serviços com segurança.")

    try:
        while True:
            if backend_proc.poll() is not None:
                log("BACKEND", f"Processo encerrado (código {backend_proc.returncode}).")
                break
            if frontend_proc.poll() is not None:
                log("FRONTEND", f"Processo encerrado (código {frontend_proc.returncode}).")
                break
            time.sleep(0.5)
    except KeyboardInterrupt:
        pass
    finally:
        terminate_process(frontend_proc, "Frontend")
        terminate_process(backend_proc, "Backend")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
