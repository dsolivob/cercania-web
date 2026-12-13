"""Acceso de solo lectura a los datos canónicos de /data."""
from __future__ import annotations

import json
from functools import lru_cache

from server.config import DATA_DIR


@lru_cache(maxsize=None)
def _json(nombre: str):
    return json.loads((DATA_DIR / nombre).read_text(encoding="utf-8"))


def respuestas() -> list[dict]:
    return _json("respuestas.json")["respuestas"]


def respuesta(caso: int) -> dict | None:
    return next((r for r in respuestas() if r["caso"] == caso), None)


def lugares() -> dict:
    return _json("lugares.json")


def cartas() -> list[dict]:
    return _json("cartas.json")


def intenciones() -> dict:
    return _json("intenciones.json")


def casos_demo() -> list[dict]:
    return _json("casos_demo.json")["casos"]


def festivos() -> set[str]:
    return set(_json("festivos_co.json")["festivos"])
