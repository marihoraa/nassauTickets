"""
Logs Estruturados (JSON) e Métricas Operacionais — Observabilidade (Item 8.1 do Edital)
"""

import json
import logging
import sys
import threading
import time
from datetime import datetime, timezone


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "timestamp": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        extra = getattr(record, "extra_fields", None)
        if isinstance(extra, dict):
            payload.update(extra)
        return json.dumps(payload, ensure_ascii=False)


def configure_structured_logging() -> logging.Logger:
    logger = logging.getLogger("nassautickets")
    if not logger.handlers:
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(JsonFormatter())
        logger.addHandler(handler)
        logger.setLevel(logging.INFO)
        logger.propagate = False
    return logger


class MetricsCollector:
    def __init__(self):
        self._lock = threading.Lock()
        self.started_at = time.time()
        self.total_requests = 0
        self.total_errors_4xx = 0
        self.total_errors_5xx = 0
        self.total_latency_ms = 0.0
        self.by_endpoint: dict[str, int] = {}

    def record(self, method: str, path: str, status_code: int, latency_ms: float) -> None:
        key = f"{method} {path}"
        with self._lock:
            self.total_requests += 1
            self.total_latency_ms += latency_ms
            if 400 <= status_code < 500:
                self.total_errors_4xx += 1
            elif status_code >= 500:
                self.total_errors_5xx += 1
            self.by_endpoint[key] = self.by_endpoint.get(key, 0) + 1

    def snapshot(self) -> dict:
        with self._lock:
            avg_ms = (
                round(self.total_latency_ms / self.total_requests, 2)
                if self.total_requests > 0
                else 0.0
            )
            return {
                "uptimeSeconds": int(time.time() - self.started_at),
                "totalRequests": self.total_requests,
                "errors4xx": self.total_errors_4xx,
                "errors5xx": self.total_errors_5xx,
                "avgLatencyMs": avg_ms,
                "topEndpoints": dict(
                    sorted(self.by_endpoint.items(), key=lambda kv: kv[1], reverse=True)[:15]
                ),
            }


metrics_collector = MetricsCollector()
