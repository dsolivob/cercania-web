"""Comprensión del relato por palabras clave (DEMOSTRACIÓN).

Propone rutas para que la persona confirme o corrija. No reemplaza el motor de orientación del equipo.
La versión web (public/assets/js/core/nlu.js) implementa exactamente la misma lógica.
"""
from __future__ import annotations

import re
import unicodedata

from server.services import datos


def normalizar(texto: str) -> str:
    sin_tildes = unicodedata.normalize("NFD", texto or "")
    sin_tildes = "".join(c for c in sin_tildes if unicodedata.category(c) != "Mn")
    limpio = re.sub(r"[^a-z0-9ñ ]+", " ", sin_tildes.lower().replace("ñ", "n"))
    return re.sub(r"\s+", " ", limpio).strip()


def _contiene(texto_norm: str, clave: str) -> bool:
    clave = normalizar(clave)
    return bool(clave) and re.search(rf"(^| ){re.escape(clave)}", texto_norm) is not None


def hay_peligro(texto: str) -> bool:
    norm = normalizar(texto)
    return any(_contiene(norm, p) for p in datos.intenciones()["peligro"])


def clasificar(texto: str) -> dict:
    norm = normalizar(texto)
    ranking = []
    for caso, claves in datos.intenciones()["casos"].items():
        puntaje = sum(len(normalizar(c).split()) for c in claves if _contiene(norm, c))
        if puntaje:
            ranking.append({"caso": int(caso), "puntaje": puntaje})
    ranking.sort(key=lambda r: (-r["puntaje"], r["caso"]))
    return {"peligro": hay_peligro(texto), "ranking": ranking[:3]}
