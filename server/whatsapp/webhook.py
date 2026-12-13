"""Webhook de WhatsApp Cloud API: verificación (GET), firma y procesamiento de mensajes (POST)."""
from __future__ import annotations

import hashlib
import hmac
import logging
import threading
from collections import OrderedDict

from server.bot.engine import Motor
from server.config import CONFIG
from server.whatsapp import client

log = logging.getLogger("cercania.webhook")

_vistos: "OrderedDict[str, None]" = OrderedDict()
_vistos_lock = threading.Lock()


def verificar_suscripcion(params: dict[str, str]) -> str | None:
    """Devuelve el challenge si el token coincide (configuración del webhook en Meta)."""
    if params.get("hub.mode") == "subscribe" and hmac.compare_digest(
            params.get("hub.verify_token", ""), CONFIG.wa_verify_token):
        return params.get("hub.challenge", "")
    return None


def firma_valida(cuerpo: bytes, cabecera: str | None, secreto: str | None = None) -> bool:
    """Valida X-Hub-Signature-256. Si no hay secreto configurado (desarrollo), se acepta."""
    secreto = CONFIG.wa_app_secret if secreto is None else secreto
    if not secreto:
        return True
    if not cabecera or not cabecera.startswith("sha256="):
        return False
    esperado = hmac.new(secreto.encode(), cuerpo, hashlib.sha256).hexdigest()
    return hmac.compare_digest(esperado, cabecera.split("=", 1)[1])


def _ya_procesado(message_id: str) -> bool:
    """WhatsApp puede reenviar el mismo evento: evitamos responder dos veces (idempotencia)."""
    with _vistos_lock:
        if message_id in _vistos:
            return True
        _vistos[message_id] = None
        while len(_vistos) > 2000:
            _vistos.popitem(last=False)
        return False


def extraer_mensajes(evento: dict) -> list[tuple[str, str, str]]:
    """Devuelve (id_mensaje, celular, texto) por cada mensaje entrante soportado."""
    salida = []
    for entrada in evento.get("entry", []):
        for cambio in entrada.get("changes", []):
            valor = cambio.get("value", {})
            for m in valor.get("messages", []) or []:
                tipo, texto = m.get("type"), None
                if tipo == "text":
                    texto = m["text"].get("body", "")
                elif tipo == "interactive":
                    i = m["interactive"]
                    texto = (i.get("button_reply") or i.get("list_reply") or {}).get("id", "")
                elif tipo == "button":
                    texto = m["button"].get("payload") or m["button"].get("text", "")
                elif tipo in {"audio", "image", "document", "video", "sticker", "location"}:
                    texto = f"__{tipo}__"
                if texto is not None:
                    salida.append((m.get("id", ""), m.get("from", ""), texto))
    return salida


def procesar(evento: dict, motor: Motor) -> int:
    procesados = 0
    for message_id, celular, texto in extraer_mensajes(evento):
        if not celular or (message_id and _ya_procesado(message_id)):
            continue
        client.marcar_leido(message_id)
        if texto.startswith("__") and texto.endswith("__"):
            respuestas = [{"texto": "Por ahora solo puedo leer mensajes de texto. "
                                    "Escríbeme con tus palabras, o escribe *MENÚ* para ver opciones.",
                           "opciones": []}]
        else:
            respuestas = motor.responder(f"wa:{celular}", texto)
        for r in respuestas:
            client.enviar(celular, r)
        procesados += 1
    return procesados
