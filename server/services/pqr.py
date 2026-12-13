"""Redacción asistida del derecho de petición de información y documentos (Ley 1755 de 2015).

El texto es un BORRADOR para que la persona lo revise. cercanIA no lo presenta por ella si no hay
integración institucional autorizada: la persona lo radica en el canal oficial de la entidad.
"""
from __future__ import annotations

from datetime import date

from server.services.dias_habiles import sumar_habiles

ENTIDADES = {
    "masc": {
        "nombre": "Entidad de conciliación (MASC)",
        "ejemplos": ["Centro de Conciliación", "Casa de Justicia", "Consultorio Jurídico", "Personería"],
    },
    "judicial": {
        "nombre": "Rama Judicial",
        "ejemplos": ["Juzgado", "Oficina de Apoyo Judicial", "Dirección Seccional de Administración Judicial"],
    },
}

DOCUMENTOS = {
    "masc": [
        "Copia del acta de conciliación",
        "Constancia de no acuerdo",
        "Certificado de inasistencia",
        "Estado de mi solicitud de conciliación",
        "Requisitos para pedir una cita",
    ],
    "judicial": [
        "Estado de mi proceso",
        "Acceso al expediente digital",
        "Copia de una providencia (decisión del juez)",
        "Certificación del proceso",
        "Información sobre una audiencia",
    ],
}

# Art. 14 Ley 1437 de 2011, sustituido por Ley 1755 de 2015.
PLAZO_DOCUMENTOS = 10
PLAZO_GENERAL = 15


def plazo_para(documento: str) -> int:
    texto = documento.lower()
    return PLAZO_DOCUMENTOS if any(p in texto for p in ("copia", "acta", "constancia", "certific", "expediente")) \
        else PLAZO_GENERAL


def redactar(*, tipo: str, entidad: str, documento: str, para_que: str, nombre: str, cedula: str,
             ciudad: str = "Bogotá D.C.", contacto: str = "", proceso: str = "", hoy: date | None = None) -> dict:
    hoy = hoy or date.today()
    plazo = plazo_para(documento)
    limite = sumar_habiles(hoy, plazo)
    ref_proceso = f" dentro del proceso o trámite con radicado {proceso}" if proceso else ""
    contacto_txt = contacto or "[escribe tu correo o dirección]"

    escrito = f"""{ciudad}, {_fecha_larga(hoy)}

Señores
{entidad}
E. S. D.

Asunto: Derecho de petición de información y documentos (artículo 23 de la Constitución Política y Ley 1755 de 2015).

Yo, {nombre}, identificado(a) con cédula de ciudadanía n.º {cedula}, en ejercicio del derecho fundamental de petición, respetuosamente solicito:

1. {documento}{ref_proceso}.

HECHOS Y JUSTIFICACIÓN
Necesito esta información o documento para lo siguiente: {para_que.strip().rstrip('.')}. No cuento con ella y reposa en esta entidad.

FUNDAMENTO
Artículo 23 de la Constitución Política; artículos 13 a 33 de la Ley 1437 de 2011, sustituidos por la Ley 1755 de 2015. Conforme al artículo 14, las peticiones de documentos e información deben resolverse dentro de los diez (10) días hábiles siguientes a su recepción, y las demás dentro de los quince (15) días hábiles.

NOTIFICACIONES
Recibiré respuesta en: {contacto_txt}.

Atentamente,


{nombre}
C.C. {cedula}
"""
    facil = (f"Le pides a {entidad} que te entregue: {documento.lower()}. "
             f"Lo necesitas para: {para_que.strip().rstrip('.')}. "
             f"La ley les da {plazo} días hábiles para responder. "
             f"Si la presentas hoy, deberían responder a más tardar el {_fecha_larga(limite)}. "
             "Guarda el número de recibido que te den.")
    return {
        "escrito": escrito,
        "facil": facil,
        "plazo": plazo,
        "fecha_limite": limite.isoformat(),
        "entidad": entidad,
        "documento": documento,
        "tipo": tipo,
    }


def borrador_tutela(caso: dict, hoy: date | None = None) -> str:
    """Borrador breve de acción de tutela por vulneración del derecho de petición."""
    hoy = hoy or date.today()
    return f"""Bogotá D.C., {_fecha_larga(hoy)}

Señor(a) Juez de la República (reparto)
E. S. D.

Referencia: Acción de tutela por vulneración del derecho fundamental de petición.
Accionante: [tu nombre y cédula]
Accionada: {caso['entidad']}

HECHOS
1. El {_fecha_larga(date.fromisoformat(caso['fecha_radicacion']))} presenté un derecho de petición ante {caso['entidad']}: {caso['tema']}.
2. A la fecha no he recibido respuesta de fondo y el plazo legal se encuentra vencido.

PRETENSIÓN
Que se ordene a {caso['entidad']} responder de fondo, de forma clara y completa, mi petición en un término de 48 horas.

FUNDAMENTO
Artículos 23 y 86 de la Constitución Política; Decreto 2591 de 1991; Ley 1755 de 2015.

PRUEBAS
Copia de la petición y del recibido.

JURAMENTO
Manifiesto bajo juramento que no he presentado otra tutela por los mismos hechos.

[Firma]
"""


MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
         "septiembre", "octubre", "noviembre", "diciembre"]


def _fecha_larga(d: date) -> str:
    return f"{d.day} de {MESES[d.month - 1]} de {d.year}"
