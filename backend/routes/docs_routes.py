import json
from pathlib import Path
from flask import Blueprint, Response, jsonify

docs_bp = Blueprint("api_docs", __name__)
SPEC_PATH = Path(__file__).resolve().parent.parent / "docs" / "openapi.json"

SWAGGER_HTML = """<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>nassauTickets API — Swagger / OpenAPI 3.0</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.18.2/swagger-ui.css" />
  <style>
    body { margin: 0; background: #f8fafc; font-family: system-ui, sans-serif; }
    .topbar { background: #0C2340 !important; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <noscript>
    <p style="padding:20px;">Habilite JavaScript ou consulte a especificação em <a href="/api/v1/openapi.json">/api/v1/openapi.json</a>.</p>
  </noscript>
  <script src="https://unpkg.com/swagger-ui-dist@5.18.2/swagger-ui-bundle.js"></script>
  <script>
    window.onload = function () {
      if (window.SwaggerUIBundle) {
        SwaggerUIBundle({
          url: '/api/v1/openapi.json',
          dom_id: '#swagger-ui',
          deepLinking: true,
          persistAuthorization: true
        });
      } else {
        document.getElementById('swagger-ui').innerHTML =
          '<div style="padding:24px;"><h2>OpenAPI JSON (Modo Offline)</h2><p>Acesse <a href="/api/v1/openapi.json">/api/v1/openapi.json</a>.</p></div>';
      }
    };
  </script>
</body>
</html>
"""


@docs_bp.get("/api/docs")
@docs_bp.get("/api/v1/docs")
def swagger_ui():
    return Response(SWAGGER_HTML, mimetype="text/html")


@docs_bp.get("/api/openapi.json")
@docs_bp.get("/api/v1/openapi.json")
def openapi_json():
    with open(SPEC_PATH, "r", encoding="utf-8") as f:
        spec = json.load(f)
    return jsonify(spec)
