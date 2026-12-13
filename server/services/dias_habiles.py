"""Cálculo estimado de días hábiles en Colombia (lunes a viernes sin festivos).

Es una estimación para orientar. El plazo real depende de la entidad y de la fecha de recibido.
"""
from __future__ import annotations

from datetime import date, timedelta

from server.services.datos import festivos


def es_habil(dia: date) -> bool:
    return dia.weekday() < 5 and dia.isoformat() not in festivos()


def sumar_habiles(inicio: date, dias: int) -> date:
    """Fecha en la que se cumplen `dias` hábiles contados desde el día siguiente a `inicio`."""
    actual, contados = inicio, 0
    while contados < dias:
        actual += timedelta(days=1)
        if es_habil(actual):
            contados += 1
    return actual


def habiles_entre(desde: date, hasta: date) -> int:
    """Días hábiles en (desde, hasta]. Negativo si hasta < desde."""
    if hasta == desde:
        return 0
    signo = 1 if hasta > desde else -1
    a, b = (desde, hasta) if signo == 1 else (hasta, desde)
    total, actual = 0, a
    while actual < b:
        actual += timedelta(days=1)
        if es_habil(actual):
            total += 1
    return total * signo
