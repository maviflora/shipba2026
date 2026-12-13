"""GLiNER local: entiende datos sensibles por significado, no por formato.

Corre en la misma compu, así que el texto nunca sale a la nube. El mod le pregunta por
http://127.0.0.1:8765/detectar y, si no está prendido, sigue sólo con las reglas.

Lo instala install.sh / install.ps1 en ~/.shipba/gliner y lo prende el mod al abrir Claude Code.
A mano:
    python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
    .venv/bin/python servidor.py            # la primera vez baja el modelo (~1 GB)
    .venv/bin/python servidor.py --bajar    # sólo baja el modelo y sale
"""
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from gliner import GLiNER

MODEL = os.environ.get("GLINER_MODEL", "urchade/gliner_multi_pii-v1")
PORT = int(os.environ.get("GLINER_PORT", "8765"))
THRESHOLD = float(os.environ.get("GLINER_UMBRAL", "0.5"))

# Etiqueta que se le pide al modelo -> tipo de dato que ve la persona.
LABELS = {
    "salary": "dato de RR.HH. (sueldo)",
    "medical condition": "dato de salud",
    "bank account number": "cuenta bancaria",
    "credit card number": "tarjeta",
    "national id number": "documento de identidad",
    "passport number": "pasaporte",
    "password": "contraseña o secreto",
    "api key": "clave de API o token",
    "home address": "domicilio",
}

import sys

print(f"Cargando {MODEL}…", flush=True)
model = GLiNER.from_pretrained(MODEL)
if "--bajar" in sys.argv:
    print("Modelo listo.", flush=True)
    sys.exit(0)


def detect(text: str):
    found = {}
    # El modelo mira ventanas cortas: un texto largo se revisa por partes.
    for start in range(0, len(text), 1500):
        for ent in model.predict_entities(text[start:start + 1500], list(LABELS), threshold=THRESHOLD):
            kind = LABELS[ent["label"]]
            found[kind] = max(found.get(kind, 0), round(float(ent["score"]), 2))
    # Nunca devuelve el dato, sólo el tipo y la confianza.
    return [{"kind": k, "score": s} for k, s in found.items()]


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        # El mod pregunta si ya está prendido antes de arrancarlo.
        if self.path != "/salud":
            self.send_error(404)
            return
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"ok")

    def do_POST(self):
        if self.path != "/detectar":
            self.send_error(404)
            return
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
        out = json.dumps({"found": detect(str(body.get("text", "")))}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(out)

    def log_message(self, *args):
        pass  # No se loguea nada: el texto puede ser sensible.


if __name__ == "__main__":
    print(f"GLiNER escuchando en http://127.0.0.1:{PORT}/detectar", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
