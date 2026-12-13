"""Registro de casos ("Mi Pasaporte").

Demo: los casos viven en memoria y se precargan con datos FICTICIOS. En producción esta clase
se reemplaza por el servicio del equipo (con titularidad y permisos resueltos en servidor).
"""
from __future__ import annotations

import copy
import hmac
import random
import threading
from datetime import date

from server.services import datos
from server.services.dias_habiles import habiles_entre, sumar_habiles

ESTADOS = {
    "en_espera": "Esperando respuesta",
    "cita_programada": "Cita programada",
    "vencido": "Plazo vencido sin respuesta",
    "respondido": "La entidad respondió",
    "resuelto": "Resuelto",
    "por_presentar": "Listo para presentar",
}


class RegistroCasos:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._casos: dict[str, dict] = {c["radicado"]: copy.deepcopy(c) for c in datos.casos_demo()}

    # --- creación -------------------------------------------------------------------------
    def crear(self, *, celular: str | None, tema: str, entidad: str, tipo: str,
              plazo: int | None, caso_ref: int | None = None, hoy: date | None = None) -> dict:
        hoy = hoy or date.today()
        with self._lock:
            while True:
                radicado = f"CER-{hoy.year}-{random.randint(1000, 9999)}"
                if radicado not in self._casos:
                    break
            caso = {
                "radicado": radicado,
                "codigo": f"{random.randint(0, 9999):04d}",
                "celular": celular,
                "titular": "Persona usuaria (demo)",
                "tema": tema,
                "caso_ref": caso_ref,
                "tipo": tipo,
                "entidad": entidad,
                "estado": "por_presentar",
                "fecha_radicacion": hoy.isoformat(),
                "plazo_dias_habiles": plazo,
                "eventos": [{"fecha": hoy.isoformat(), "titulo": "Preparaste tu solicitud",
                             "detalle": "Falta presentarla en el canal oficial de la entidad."}],
            }
            self._casos[radicado] = caso
            return copy.deepcopy(caso)

    # --- consulta con verificación de titularidad ------------------------------------------
    def consultar(self, radicado: str, *, celular: str | None = None, codigo: str | None = None) -> dict | None:
        """Devuelve el caso solo si quien consulta es su titular (mismo celular o código correcto)."""
        caso = self._casos.get(radicado.strip().upper())
        if not caso:
            return None
        por_celular = bool(celular and caso.get("celular") and _mismo_numero(celular, caso["celular"]))
        por_codigo = bool(codigo and hmac.compare_digest(str(codigo).strip(), caso["codigo"]))
        if not (por_celular or por_codigo):
            return None
        return copy.deepcopy(caso)

    def existe(self, radicado: str) -> bool:
        return radicado.strip().upper() in self._casos

    def de_celular(self, celular: str) -> list[dict]:
        return [copy.deepcopy(c) for c in self._casos.values()
                if c.get("celular") and _mismo_numero(celular, c["celular"])]


def _mismo_numero(a: str, b: str) -> bool:
    limpio = lambda n: "".join(ch for ch in n if ch.isdigit())[-10:]
    return limpio(a) == limpio(b)


def resumen_plazo(caso: dict, hoy: date | None = None) -> dict:
    """Calcula fecha límite y días hábiles restantes. Es una estimación (ver dias_habiles)."""
    hoy = hoy or date.today()
    plazo = caso.get("plazo_dias_habiles")
    if not plazo:
        return {"aplica": False}
    inicio = date.fromisoformat(caso["fecha_radicacion"])
    limite = sumar_habiles(inicio, plazo)
    restantes = habiles_entre(hoy, limite)
    transcurridos = max(0, min(plazo, habiles_entre(inicio, hoy)))
    return {
        "aplica": True,
        "plazo": plazo,
        "fecha_limite": limite.isoformat(),
        "restantes": restantes,
        "transcurridos": transcurridos,
        "vencido": restantes < 0 or caso.get("estado") == "vencido",
    }


REGISTRO = RegistroCasos()
