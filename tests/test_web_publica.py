"""La web pública (cercania-web) dentro de la app: su simulador habla con el bot de WhatsApp."""
import base64

import pytest

from core import llm, voz
from web import publica
from whatsapp import conversacion, mensajes

SESION = "prueba-1234-abcd"


def pedir_json(modelo, sistema, mensaje, esquema):
    if "consistente" in esquema["properties"]:
        return {"consistente": True, "motivo": "ninguna"}
    if "categoria" not in esquema["properties"]:
        return {"por_que": "Motivo.", "antes": "Previo.", "siguiente_paso": "Paso."}
    return {
        "categoria": "cuota_alimentos", "subcategoria": "incumplimiento", "confianza": "alta",
        "riesgo": False, "municipio": "desconocido", "datos": {"hay_menores": "desconocido"},
    }


@pytest.fixture
def estado(monkeypatch):
    sesion: dict = {}
    monkeypatch.setattr(publica.st, "session_state", sesion)
    monkeypatch.setattr(llm, "pedir_json", pedir_json)
    conversacion._MEMORIA.clear()
    return sesion


def decir(estado, texto, sesion=SESION, accion="chat"):
    n = estado.get("publica_n", 0) + 1
    publica.atender({"n": n, "accion": accion, "datos": {"sesion": sesion, "texto": texto}})
    return publica.vista()


def test_la_pagina_esta_completa():
    indice = publica.CARPETA / "index.html"
    assert indice.is_file() and "assets/js/core/streamlit.js" in indice.read_text(encoding="utf-8")
    assert (publica.CARPETA / "assets" / "js" / "core" / "streamlit.js").is_file()


def test_conversacion_con_botones(estado):
    v = decir(estado, "hola")
    assert v["respuesta_a"] == 1
    primero = v["respuesta"]["mensajes"][-1]
    assert "SÍ" in primero["texto"] and [o["id"] for o in primero["opciones"]] == ["Sí", "No"]
    assert "Cuéntame" in decir(estado, "Sí")["respuesta"]["mensajes"][0]["texto"]
    pregunta = decir(estado, "el papá no paga la cuota")["respuesta"]["mensajes"][-1]
    assert [o["id"] for o in pregunta["opciones"]][:2] == ["1", "2"]
    assert all(len(o["titulo"]) <= 48 for o in pregunta["opciones"])


def test_cada_n_se_atiende_una_vez(estado):
    decir(estado, "hola")
    antes = estado["publica_respuesta"]
    publica.atender({"n": 1, "accion": "chat", "datos": {"sesion": SESION, "texto": "Sí"}})
    assert estado["publica_respuesta"] is antes


def test_sin_base_la_conversacion_vive_en_memoria(estado):
    decir(estado, "hola")
    assert conversacion.leer(f"web:{SESION}")["paso"] == "aviso"
    conversacion.olvidar(f"web:{SESION}")
    assert conversacion.leer(f"web:{SESION}") is None


def test_sesion_invalida_y_accion_desconocida(estado):
    assert decir(estado, "hola", sesion="x")["respuesta"] == {"error": "sesion_invalida"}
    assert decir(estado, "hola", accion="borrar_todo")["respuesta"] == {"error": "accion_desconocida"}


def test_limite_de_mensajes(estado, monkeypatch):
    monkeypatch.setattr(publica, "LIMITE", 2)
    decir(estado, "hola")
    decir(estado, "hola")
    assert "muchos mensajes" in decir(estado, "hola")["respuesta"]["mensajes"][0]["texto"]


def test_un_error_del_bot_no_tumba_la_pagina(estado, monkeypatch):
    monkeypatch.setattr(conversacion, "atender", lambda *a: 1 / 0)
    assert decir(estado, "hola")["respuesta"]["mensajes"][0]["texto"] == mensajes.ERROR


def nota(estado, audio=b"OggS-audio", tipo="audio/webm;codecs=opus"):
    n = estado.get("publica_n", 0) + 1
    datos = {"sesion": SESION, "audio": base64.b64encode(audio).decode(), "tipo": tipo}
    publica.atender({"n": n, "accion": "audio", "datos": datos})
    return publica.vista()["respuesta"]


def test_nota_de_voz_se_escucha_como_en_whatsapp(estado, monkeypatch):
    oido = {}
    monkeypatch.setattr(voz, "disponible", lambda: True)
    monkeypatch.setattr(voz, "transcribir", lambda a, archivo: oido.update(a=a, archivo=archivo) or "El papá no paga la cuota.")
    assert "aviso" in nota(estado)["mensajes"][0]["texto"] or "acepta" in nota(estado)["mensajes"][0]["texto"]
    assert oido == {}  # antes de aceptar el aviso no se escucha
    decir(estado, "Sí")
    r = nota(estado)
    assert oido == {"a": b"OggS-audio", "archivo": "nota.webm"}
    assert r["dicho"] == "El papá no paga la cuota"
    assert r["mensajes"][-1]["opciones"]  # el bot siguió la conversación con lo que se dijo


def test_nota_de_voz_sin_groq_o_que_falla(estado, monkeypatch):
    monkeypatch.setattr(voz, "disponible", lambda: False)
    assert nota(estado)["mensajes"][0]["texto"] == mensajes.solo_texto()
    monkeypatch.setattr(voz, "disponible", lambda: True)
    decir(estado, "hola")
    decir(estado, "Sí")

    def falla(a, archivo):
        raise voz.ErrorVoz("Groq respondió 500")

    monkeypatch.setattr(voz, "transcribir", falla)
    assert nota(estado)["mensajes"][0]["texto"] == mensajes.NO_SE_OYE
    monkeypatch.setattr(voz, "transcribir", lambda a, archivo: " Gracias. ")
    assert nota(estado)["mensajes"][0]["texto"] == mensajes.NO_SE_OYE
    assert nota(estado, audio=b"x" * (publica.MAX_AUDIO + 1))["mensajes"][0]["texto"] == mensajes.NO_SE_OYE


def test_en_la_web_no_se_ofrece_pasaporte(monkeypatch):
    # Sin teléfono no hay pasaporte, y sin base no se intenta conectar.
    monkeypatch.setattr(conversacion.pasaporte, "buscar", lambda t: 1 / 0)
    monkeypatch.setattr(conversacion, "guardar", lambda *a: None)
    monkeypatch.setattr(conversacion, "_a_resultado", lambda d: None)
    r = conversacion._estadisticas("web:abc", "no", "no", {})
    assert "NUEVO" in r[0]


def test_los_pdf_llegan_para_descargar():
    salida = publica.a_web(mensajes.Archivo("Tus pasos", b"%PDF-1.4", "pasos.pdf"))
    assert salida["archivo"]["nombre"] == "pasos.pdf"
    assert base64.b64decode(salida["archivo"]["pdf"]) == b"%PDF-1.4"


def test_etiquetas_cortan_en_palabra_completa():
    largo = publica.corto("Fijar por primera vez la cuota de sostenimiento de un menor")
    assert largo == "Fijar por primera vez la cuota de…"
