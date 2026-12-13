"""Servidor de cercanIA (sin dependencias externas).

- Sirve la web estática de /public.
- GET/POST /webhook     -> WhatsApp Cloud API.
- POST /api/chat        -> el simulador de WhatsApp de la web usa el mismo motor del bot.
- POST /api/casos       -> consulta de "Mi Pasaporte" con verificación de código.
- GET  /api/salud       -> estado del servicio.

Uso:  py server/app.py     (Windows)   ·   python3 server/app.py   (macOS / Linux)
"""
from __future__ import annotations

import json
import logging
import mimetypes
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qsl, unquote, urlparse

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from server.bot.engine import Motor  # noqa: E402
from server.config import CONFIG, PUBLIC_DIR  # noqa: E402
from server.services import casos as casos_srv  # noqa: E402
from server.whatsapp import webhook  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s  %(levelname)-7s %(name)s  %(message)s")
log = logging.getLogger("cercania")

MOTOR = Motor(minutos_sesion=CONFIG.sesion_minutos)
MAX_CUERPO = 256 * 1024
mimetypes.add_type("image/webp", ".webp")
mimetypes.add_type("application/javascript", ".js")


class Manejador(BaseHTTPRequestHandler):
    server_version = "cercanIA/1.0"

    # ------------------------------------------------------------ utilidades
    def _json(self, estado: int, datos: dict) -> None:
        cuerpo = json.dumps(datos, ensure_ascii=False).encode("utf-8")
        self.send_response(estado)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(cuerpo)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(cuerpo)

    def _texto(self, estado: int, texto: str) -> None:
        cuerpo = texto.encode("utf-8")
        self.send_response(estado)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)

    def _leer_cuerpo(self) -> bytes | None:
        largo = int(self.headers.get("Content-Length") or 0)
        if largo > MAX_CUERPO:
            self._json(413, {"error": "Mensaje demasiado grande"})
            return None
        return self.rfile.read(largo) if largo else b""

    def log_message(self, formato, *args):  # sin datos personales en el registro
        log.debug("%s %s", self.command, self.path.split("?")[0])

    # ------------------------------------------------------------ GET
    def do_GET(self):
        url = urlparse(self.path)
        if url.path == "/webhook":
            challenge = webhook.verificar_suscripcion(dict(parse_qsl(url.query)))
            return self._texto(200, challenge) if challenge is not None else self._texto(403, "Token inválido")
        if url.path == "/api/salud":
            return self._json(200, {"ok": True, "whatsapp": "real" if CONFIG.whatsapp_real else "simulado"})
        return self._estatico(url.path)

    def _estatico(self, ruta: str) -> None:
        ruta = unquote(ruta)
        if ruta.endswith("/"):
            ruta += "index.html"
        archivo = (PUBLIC_DIR / ruta.lstrip("/")).resolve()
        if PUBLIC_DIR.resolve() not in archivo.parents or not archivo.is_file():
            return self._texto(404, "No encontrado")
        tipo = mimetypes.guess_type(archivo.name)[0] or "application/octet-stream"
        if tipo.startswith("text/") or tipo.endswith("javascript"):
            tipo += "; charset=utf-8"
        datos = archivo.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(datos)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(datos)

    # ------------------------------------------------------------ POST
    def do_POST(self):
        url = urlparse(self.path)
        cuerpo = self._leer_cuerpo()
        if cuerpo is None:
            return

        if url.path == "/webhook":
            if not webhook.firma_valida(cuerpo, self.headers.get("X-Hub-Signature-256")):
                return self._texto(401, "Firma inválida")
            try:
                evento = json.loads(cuerpo or b"{}")
            except json.JSONDecodeError:
                return self._texto(400, "JSON inválido")
            # Meta exige responder rápido: procesamos en segundo plano.
            threading.Thread(target=webhook.procesar, args=(evento, MOTOR), daemon=True).start()
            return self._texto(200, "EVENT_RECEIVED")

        try:
            datos = json.loads(cuerpo or b"{}")
        except json.JSONDecodeError:
            return self._json(400, {"error": "JSON inválido"})

        if url.path == "/api/chat":
            sesion = str(datos.get("sesion", ""))[:64]
            texto = str(datos.get("texto", ""))[:2000]
            if not sesion:
                return self._json(400, {"error": "Falta la sesión"})
            return self._json(200, {"mensajes": MOTOR.responder(f"web:{sesion}", texto)})

        if url.path == "/api/casos":
            caso = casos_srv.REGISTRO.consultar(str(datos.get("radicado", "")), codigo=str(datos.get("codigo", "")))
            if not caso:
                return self._json(404, {"error": "No encontramos un caso con ese número y código."})
            caso.pop("codigo", None)
            caso.pop("celular", None)
            return self._json(200, {"caso": caso, "plazo": casos_srv.resumen_plazo(caso)})

        return self._json(404, {"error": "Ruta no encontrada"})


def main() -> None:
    servidor = ThreadingHTTPServer((CONFIG.host, CONFIG.port), Manejador)
    modo = "REAL (Cloud API)" if CONFIG.whatsapp_real else "SIMULADO (sin credenciales)"
    log.info("cercanIA en http://%s:%s  ·  WhatsApp: %s", CONFIG.host, CONFIG.port, modo)
    log.info("Webhook: http://%s:%s/webhook  ·  Ctrl+C para detener", CONFIG.host, CONFIG.port)
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        log.info("Servidor detenido.")
    finally:
        servidor.server_close()


if __name__ == "__main__":
    main()
