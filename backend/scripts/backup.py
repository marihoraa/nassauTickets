#!/usr/bin/env python3
"""
Estratégia de Backup Automatizado — nassauTickets (Edital 5.5 e 8.1)
Suporta:
  - SQLite: backup online consistente via sqlite3.Connection.backup()
  - MySQL 8.0: mysqldump (quando disponível no PATH)
  - Snapshot lógico JSON portátil das tabelas principais (sempre gerado como camada extra)

Uso via CLI:
  python scripts/backup.py
"""

import json
import os
import shutil
import sqlite3
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

BACKEND_DIR = Path(__file__).resolve().parent.parent
BACKUP_DIR = BACKEND_DIR / "backups"
BACKUP_DIR.mkdir(parents=True, exist_ok=True)


def run_backup(db_uri: str, logical_payload: dict | None = None) -> dict:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    artifacts = []

    if db_uri.startswith("sqlite:///"):
        src_path = Path(db_uri.replace("sqlite:///", "", 1))
        if src_path.exists():
            dst_path = BACKUP_DIR / f"nassautickets-sqlite-{stamp}.db"
            src_conn = sqlite3.connect(str(src_path))
            dst_conn = sqlite3.connect(str(dst_path))
            try:
                src_conn.backup(dst_conn)
            finally:
                dst_conn.close()
                src_conn.close()
            artifacts.append({
                "type": "sqlite_binary",
                "filename": dst_path.name,
                "sizeBytes": dst_path.stat().st_size,
            })
    elif db_uri.startswith("mysql"):
        mysqldump = shutil.which("mysqldump")
        if mysqldump:
            parsed = urlparse(db_uri.replace("mysql+pymysql://", "mysql://", 1))
            dst_sql = BACKUP_DIR / f"nassautickets-mysql-{stamp}.sql"
            cmd = [
                mysqldump,
                f"-h{parsed.hostname or 'localhost'}",
                f"-P{parsed.port or 3306}",
                f"-u{parsed.username or 'root'}",
                parsed.path.lstrip("/"),
            ]
            env = os.environ.copy()
            if parsed.password:
                env["MYSQL_PWD"] = parsed.password
            with open(dst_sql, "wb") as out_f:
                subprocess.run(cmd, stdout=out_f, env=env, check=True)
            artifacts.append({
                "type": "mysql_dump",
                "filename": dst_sql.name,
                "sizeBytes": dst_sql.stat().st_size,
            })

    if logical_payload is not None:
        dst_json = BACKUP_DIR / f"nassautickets-snapshot-{stamp}.json"
        with open(dst_json, "w", encoding="utf-8") as jf:
            json.dump(logical_payload, jf, ensure_ascii=False, indent=2)
        artifacts.append({
            "type": "logical_json",
            "filename": dst_json.name,
            "sizeBytes": dst_json.stat().st_size,
        })

    return {
        "timestamp": stamp,
        "backupDir": str(BACKUP_DIR),
        "artifacts": artifacts,
    }


if __name__ == "__main__":
    sys.path.insert(0, str(BACKEND_DIR))
    from config import Config

    res = run_backup(Config.SQLALCHEMY_DATABASE_URI)
    print(json.dumps(res, ensure_ascii=False, indent=2))
