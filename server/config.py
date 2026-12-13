"""Configuración leída de variables de entorno y, si existe, del archivo .env en la raíz."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
DATA_DIR = RAIZ / "data"
PUBLIC_DIR = RAIZ / "public"


def _cargar_env(ruta: Path) -> None:
    """Carga un .env sencillo (CLAVE=valor). Las variables ya definidas en el sistema tienen prioridad."""
    if not ruta.exists():
        return
    for linea in ruta.read_text(encoding="utf-8").splitlines():
        linea = linea.strip()
        if not linea or linea.startswith("#") or "=" not in linea:
            continue
        clave, valor = linea.split("=", 1)
        os.environ.setdefault(clave.strip(), valor.strip().strip('"').strip("'"))


_cargar_env(RAIZ / ".env")


@dataclass(frozen=True)
class Config:
    host: str = os.getenv("HOST", "127.0.0.1")
    port: int = int(os.getenv("PORT", "8000"))
    # WhatsApp Cloud API (Meta)
    wa_token: str = os.getenv("WHATSAPP_TOKEN", "")
    wa_phone_number_id: str = os.getenv("WHATSAPP_PHONE_NUMBER_ID", "")
    wa_verify_token: str = os.getenv("WHATSAPP_VERIFY_TOKEN", "cercania-verificacion-local")
    wa_app_secret: str = os.getenv("WHATSAPP_APP_SECRET", "")
    graph_version: str = os.getenv("GRAPH_API_VERSION", "v21.0")
    # Minutos de inactividad antes de borrar la conversación de memoria.
    sesion_minutos: int = int(os.getenv("SESION_MINUTOS", "30"))

    @property
    def whatsapp_real(self) -> bool:
        """Solo se envían mensajes reales si hay token e ID de número configurados."""
        return bool(self.wa_token and self.wa_phone_number_id)


CONFIG = Config()
