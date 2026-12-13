"""La página pública de cercanIA dentro de esta app: la interfaz del repositorio cercania-web.

web/publica/ es una copia de la carpeta public/ de cercania-web (se actualiza con
scripts/traer_web_publica.py). Se muestra a pantalla completa, como la web nueva de web/front.

Su simulador de WhatsApp habla con el bot de whatsapp/ por mensajes, sin pasar por Internet:
el navegador manda {"n", "accion": "chat", "datos": {"sesion", "texto"}} y recibe la misma
conversación que en WhatsApp, con sus botones y sus PDF. Nunca se registra lo que escribe la persona.
"""
import base64
import logging
import re
import time
from pathlib import Path

import streamlit as st
import streamlit.components.v1 as components

from core import voz
from core.texto import normalizar
from web import puente
from whatsapp import conversacion, mensajes

log = logging.getLogger(__name__)

CARPETA = Path(__file__).resolve().parent / "publica"
_componente = components.declare_component("cercania_publica", path=str(CARPETA))

SESION = re.compile(r"^[A-Za-z0-9-]{8,64}$")
OPCION = re.compile(r"^\*(\d+)\.\*\s+(.+)$", re.MULTILINE)
LIMITE = 40  # mensajes por sesión del navegador...
VENTANA = 600  # ...cada 10 minutos: cada mensaje gasta créditos de Claude


def corto(texto: str, largo: int = 44) -> str:
    """Etiqueta de botón: corta en una palabra completa. El texto entero queda en la descripción."""
    if len(texto) <= largo:
        return texto
    return texto[:largo].rsplit(" ", 1)[0].rstrip(" ,;:") + "…"


def a_web(respuesta) -> dict:
    """Un mensaje del bot para el simulador: texto, botones (Sí/No, Saltar o numerados) y PDF."""
    if isinstance(respuesta, mensajes.Archivo):
        return {
            "texto": str(respuesta),
            "opciones": [],
            "archivo": {"nombre": respuesta.nombre, "pdf": base64.b64encode(respuesta.pdf).decode("ascii")},
        }
    texto = str(respuesta)
    botones = [{"id": b, "titulo": b} for b in mensajes.botones(texto)]
    if not botones and "Responde con el número" in texto:
        botones = [{"id": n, "titulo": f"{n}. {corto(t)}", "descripcion": t} for n, t in OPCION.findall(texto)]
    return {"texto": texto, "opciones": botones[:10]}


def _demasiados() -> bool:
    ahora = time.monotonic()
    usos = [t for t in st.session_state.get("publica_usos", []) if ahora - t < VENTANA]
    if len(usos) >= LIMITE:
        st.session_state["publica_usos"] = usos
        return True
    st.session_state["publica_usos"] = [*usos, ahora]
    return False


def chat(datos: dict, contar: bool = True) -> dict:
    sesion, texto = str(datos.get("sesion") or ""), str(datos.get("texto") or "")
    if not SESION.match(sesion):
        return {"error": "sesion_invalida"}
    if contar and _demasiados():
        return {"mensajes": [{"texto": "Has enviado muchos mensajes seguidos. Espera unos minutos y vuelve a intentarlo.", "opciones": []}]}
    texto = texto[: conversacion.MAX_CARACTERES]
    try:
        respuestas = conversacion.atender(f"web:{sesion}", texto) if texto.strip() else [mensajes.solo_texto()]
    except Exception as e:  # noqa: BLE001
        log.error("No se pudo atender un mensaje de la web (%s)", type(e).__name__)
        respuestas = [mensajes.ERROR]
    return {"mensajes": [a_web(r) for r in respuestas]}


FORMATOS = {"audio/webm": "nota.webm", "audio/ogg": "nota.ogg", "audio/mp4": "nota.mp4", "audio/wav": "nota.wav"}
MAX_AUDIO = 4 * 1024 * 1024  # unos 3 minutos de nota de voz del navegador


def audio(datos: dict) -> dict:
    """Una nota de voz del simulador: igual que en WhatsApp (whatsapp/bot.escuchar), el audio no se guarda.

    Devuelve además lo que se entendió, para mostrarlo en la burbuja de la persona.
    """
    sesion = str(datos.get("sesion") or "")
    if not SESION.match(sesion):
        return {"error": "sesion_invalida"}
    if _demasiados():
        return {"mensajes": [{"texto": "Has enviado muchos mensajes seguidos. Espera unos minutos y vuelve a intentarlo.", "opciones": []}]}
    clave = f"web:{sesion}"
    if not voz.disponible():
        return {"mensajes": [a_web(mensajes.solo_texto())]}
    try:
        if not conversacion.acepto_aviso(clave):  # antes del aviso no se escucha
            return {"mensajes": [a_web(r) for r in conversacion.atender(clave, "")]}
        crudo = base64.b64decode(str(datos.get("audio") or ""), validate=True)
        if not crudo or len(crudo) > MAX_AUDIO:
            return {"mensajes": [a_web(mensajes.NO_SE_OYE)]}
        tipo = str(datos.get("tipo") or "").split(";")[0]
        texto = voz.transcribir(crudo, FORMATOS.get(tipo, "nota.webm")).rstrip(" .")
    except (ValueError, voz.ErrorVoz) as e:
        log.error("No se pudo escuchar una nota de voz de la web (%s)", type(e).__name__)
        return {"mensajes": [a_web(mensajes.NO_SE_OYE)]}
    except Exception as e:  # noqa: BLE001
        log.error("No se pudo atender una nota de voz de la web (%s)", type(e).__name__)
        return {"mensajes": [a_web(mensajes.ERROR)]}
    if normalizar(texto) in ("", "gracias"):  # lo que Whisper inventa en silencio
        return {"mensajes": [a_web(mensajes.NO_SE_OYE)]}
    respuesta = chat({"sesion": sesion, "texto": texto}, contar=False)
    return {"dicho": texto[: conversacion.MAX_CARACTERES], **respuesta}


ACCIONES = {"chat": chat, "audio": audio}


def atender(mensaje) -> None:
    """Atiende cada n una sola vez, aunque Streamlit vuelva a correr la página."""
    if not isinstance(mensaje, dict):
        return
    n = mensaje.get("n")
    if not isinstance(n, int) or n == st.session_state.get("publica_n"):
        return
    st.session_state["publica_n"] = n
    funcion = ACCIONES.get(str(mensaje.get("accion", "")))
    datos = mensaje.get("datos")
    st.session_state["publica_respuesta"] = (
        funcion(datos if isinstance(datos, dict) else {}) if funcion else {"error": "accion_desconocida"}
    )


def vista() -> dict:
    rev = st.session_state.get("publica_rev", 0) + 1
    st.session_state["publica_rev"] = rev
    return {
        "rev": rev,
        "respuesta_a": st.session_state.get("publica_n"),
        "respuesta": st.session_state.get("publica_respuesta"),
    }


def mostrar() -> None:
    """Página de inicio: la web pública a pantalla completa."""
    st.html(puente.CSS)
    atender(st.session_state.get("cercania_publica"))
    _componente(vista=vista(), key="cercania_publica", default=None)
