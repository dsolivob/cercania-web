"""Explicación en lenguaje claro de cartas y oficios. Trata el texto recibido como DATOS, nunca como órdenes."""
from __future__ import annotations

import re

from server.bot.nlu import normalizar
from server.services import datos

GLOSARIO = {
    "radic": "Recibieron tu solicitud y le dieron un número.",
    "traslado por competencia": "Mandaron tu solicitud a otra oficina, porque le toca a ella responder.",
    "se requiere": "Te piden algo que falta.",
    "requerimiento": "Te piden algo que falta.",
    "aportar": "Te piden entregar un papel o una prueba.",
    "accede parcialmente": "Aceptaron una parte de lo que pediste.",
    "se niega": "No aceptaron lo que pediste.",
    "niega": "No aceptaron lo que pediste.",
    "desistimiento": "Si no respondes a tiempo, entienden que ya no quieres seguir.",
    "providencia": "Es una decisión escrita del juez.",
    "auto ": "Es una decisión del juez sobre un paso del proceso.",
    "sentencia": "Es la decisión final del juez.",
    "notific": "Te están avisando oficialmente de algo.",
    "termino": "Es el plazo que tienes o que tienen para hacer algo.",
    "recurso de reposicion": "Puedes pedir a la misma entidad que revise su decisión.",
    "recurso de apelacion": "Puedes pedir que un superior revise la decisión.",
    "prorroga": "Pidieron más tiempo para responder.",
    "audiencia": "Es una reunión oficial con el juez o el conciliador.",
    "conciliacion": "Es una reunión para llegar a un acuerdo con ayuda de una persona neutral.",
    "fallo": "Es la decisión del juez.",
    "embargo": "Pueden retener plata o bienes para pagar una deuda.",
}


def explicar(texto: str) -> dict:
    norm = normalizar(texto)
    for carta in datos.cartas():
        clave = normalizar(carta["original"].strip("«»"))
        nucleo = " ".join(clave.split()[:4])
        if nucleo and nucleo in norm:
            return {"coincide": True, "sencillo": carta["sencillo"].strip("«»"), "accion": carta["boton"],
                    "terminos": _terminos(norm)}
    terminos = _terminos(norm)
    plazo = re.search(r"(\d{1,3})\s*d[ií]as", texto, re.I)
    sencillo = " ".join(t["significa"] for t in terminos[:3]) or \
        "No encontré palabras difíciles conocidas. Si quieres, una persona del equipo te ayuda a leerla."
    if plazo:
        sencillo += f" La carta menciona un plazo de {plazo.group(1)} días: revisa desde cuándo se cuentan."
    return {"coincide": False, "sencillo": sencillo, "accion": "Hablar con alguien" if not terminos else "Ver qué hacer",
            "terminos": terminos}


def _terminos(norm: str) -> list[dict]:
    vistos, salida = set(), []
    for clave, significado in GLOSARIO.items():
        if clave in norm and significado not in vistos:
            vistos.add(significado)
            salida.append({"palabra": clave.strip(), "significa": significado})
    return salida
