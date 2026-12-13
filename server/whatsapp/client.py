"""Cliente mínimo de WhatsApp Cloud API (Meta Graph API) con urllib.

Convierte los mensajes del motor al formato de WhatsApp:
- 1 a 3 opciones  -> mensaje interactivo con botones (título máx. 20 caracteres)
- 4 a 10 opciones -> mensaje interactivo de lista (título de fila máx. 24, descripción máx. 72)
- más de 10       -> texto con opciones numeradas

Sin WHATSAPP_TOKEN y WHATSAPP_PHONE_NUMBER_ID funciona en modo SIMULADO: no envía nada y solo
registra en consola que habría enviado un mensaje (sin su contenido, para no exponer datos).
"""
from __future__ import annotations

import json
import logging
import urllib.error
import urllib.request

from server.config import CONFIG

log = logging.getLogger("cercania.whatsapp")


def _recortar(texto: str, n: int) -> str:
    return texto if len(texto) <= n else texto[: n - 1] + "…"


def a_payload(destino: str, mensaje: dict) -> dict:
    texto = _recortar(mensaje["texto"], 4096)
    opciones = mensaje.get("opciones") or []
    base = {"messaging_product": "whatsapp", "recipient_type": "individual", "to": destino}

    if not opciones:
        return {**base, "type": "text", "text": {"preview_url": False, "body": texto}}

    if len(opciones) <= 3:
        return {**base, "type": "interactive", "interactive": {
            "type": "button",
            "body": {"text": _recortar(texto, 1024)},
            "action": {"buttons": [
                {"type": "reply", "reply": {"id": o["id"], "title": _recortar(o["titulo"], 20)}}
                for o in opciones]},
        }}

    if len(opciones) <= 10:
        return {**base, "type": "interactive", "interactive": {
            "type": "list",
            "body": {"text": _recortar(texto, 1024)},
            "action": {
                "button": _recortar(mensaje.get("boton_lista") or "Ver opciones", 20),
                "sections": [{"title": "Opciones", "rows": [
                    {"id": o["id"], "title": _recortar(o["titulo"], 24),
                     **({"description": _recortar(o["descripcion"], 72)} if o.get("descripcion") else {})}
                    for o in opciones]}],
            },
        }}

    numeradas = "\n".join(f"{i}. {o['titulo']}" for i, o in enumerate(opciones, 1))
    return {**base, "type": "text", "text": {"preview_url": False, "body": _recortar(f"{texto}\n\n{numeradas}", 4096)}}


def enviar(destino: str, mensaje: dict) -> bool:
    payload = a_payload(destino, mensaje)
    if not CONFIG.whatsapp_real:
        log.info("[SIMULADO] mensaje %s para …%s (%d opciones)", payload["type"], destino[-4:],
                 len(mensaje.get("opciones") or []))
        return True
    url = f"https://graph.facebook.com/{CONFIG.graph_version}/{CONFIG.wa_phone_number_id}/messages"
    req = urllib.request.Request(
        url, data=json.dumps(payload).encode("utf-8"), method="POST",
        headers={"Authorization": f"Bearer {CONFIG.wa_token}", "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return 200 <= resp.status < 300
    except urllib.error.HTTPError as e:
        log.error("WhatsApp respondió %s: %s", e.code, e.read()[:300])
    except urllib.error.URLError as e:
        log.error("No se pudo contactar WhatsApp: %s", e.reason)
    return False


def marcar_leido(message_id: str) -> None:
    if not CONFIG.whatsapp_real:
        return
    url = f"https://graph.facebook.com/{CONFIG.graph_version}/{CONFIG.wa_phone_number_id}/messages"
    cuerpo = {"messaging_product": "whatsapp", "status": "read", "message_id": message_id}
    req = urllib.request.Request(url, data=json.dumps(cuerpo).encode(), method="POST",
                                 headers={"Authorization": f"Bearer {CONFIG.wa_token}",
                                          "Content-Type": "application/json"})
    try:
        urllib.request.urlopen(req, timeout=10).close()
    except urllib.error.URLError:
        pass
