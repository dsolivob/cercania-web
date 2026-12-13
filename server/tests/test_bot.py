"""Pruebas del bot y servicios. Ejecutar desde la raíz:  py -m unittest discover -s server/tests -t ."""
import hashlib
import hmac
import json
import unittest
from datetime import date

from server.bot import nlu
from server.bot.engine import Motor
from server.services import casos as casos_srv
from server.services import cartas, pqr
from server.services.dias_habiles import habiles_entre, sumar_habiles
from server.whatsapp import client, webhook

HOY = date(2026, 12, 13)


def textos(mensajes):
    return "\n".join(m["texto"] for m in mensajes)


def ids(mensajes):
    return [o["id"] for m in mensajes for o in m["opciones"]]


class TestNLU(unittest.TestCase):
    def test_normaliza_tildes(self):
        self.assertEqual(nlu.normalizar("¡Mi EPS no entregó el medicamento!"), "mi eps no entrego el medicamento")

    def test_clasifica_cuota(self):
        r = nlu.clasificar("El papá de mi hijo no da la cuota de alimentos")
        self.assertEqual(r["ranking"][0]["caso"], 1)
        self.assertFalse(r["peligro"])

    def test_clasifica_eps(self):
        self.assertEqual(nlu.clasificar("La EPS no me entrega un medicamento")["ranking"][0]["caso"], 27)

    def test_detecta_peligro(self):
        self.assertTrue(nlu.hay_peligro("mi pareja me pega y me amenaza"))
        self.assertFalse(nlu.hay_peligro("mi vecino pone música"))


class TestDiasHabiles(unittest.TestCase):
    def test_salta_fin_de_semana_y_festivo(self):
        # 2026-12-04 es viernes; 2026-12-08 es festivo.
        self.assertEqual(sumar_habiles(date(2026, 12, 4), 2), date(2026, 12, 9))

    def test_habiles_entre(self):
        self.assertEqual(habiles_entre(date(2026, 12, 7), date(2026, 12, 11)), 3)
        self.assertEqual(habiles_entre(date(2026, 12, 11), date(2026, 12, 7)), -3)


class TestFlujos(unittest.TestCase):
    def setUp(self):
        self.motor = Motor(registro=casos_srv.RegistroCasos())

    def hablar(self, sid, *entradas):
        r = []
        for e in entradas:
            r = self.motor.responder(sid, e, hoy=HOY)
        return r

    def test_pide_permiso_antes_del_menu(self):
        r = self.hablar("wa:573000000001", "hola")
        self.assertIn("permiso", textos(r))
        self.assertEqual(ids(r), ["si", "no"])

    def test_sin_permiso_solo_info_publica(self):
        r = self.hablar("wa:573000000001", "hola", "no")
        self.assertIn("5", ids(r))
        self.assertNotIn("1", ids(r))

    def test_orientacion_completa(self):
        r = self.hablar("wa:573000000002", "hola", "si", "1", "El papá de mi hijo no le da la cuota")
        self.assertIn("Fijar por primera vez", textos(r))
        r = self.hablar("wa:573000000002", "si")
        self.assertIn("ICBF", textos(r))
        self.assertIn("pqr", ids(r))

    def test_urgencia_en_relato(self):
        r = self.hablar("wa:573000000003", "hola", "si", "1", "mi esposo me pega y me amenaza con un cuchillo")
        self.assertIn("123", textos(r))
        self.assertIn("salvo", ids(r))

    def test_urgencia_global(self):
        r = self.hablar("wa:573000000003", "hola", "si", "2", "urgente")
        self.assertIn("155", textos(r))

    def test_pqr_genera_escrito_y_caso(self):
        sid = "wa:573000000004"
        r = self.hablar(sid, "hola", "si", "2", "masc", "Centro de Conciliación de la Personería",
                        "d1", "Para cobrar las cuotas atrasadas", "Ana Pérez Gómez", "1.000.000.001",
                        "ana@ejemplo.co")
        self.assertIn("10 días hábiles", textos(r))
        r = self.hablar(sid, "generar")
        t = textos(r)
        self.assertIn("Ley 1755 de 2015", t)
        self.assertIn("CER-2026-", t)
        self.assertIn("Ahora tú lo presentas", t)

    def test_consulta_exige_titularidad(self):
        # Otro celular no ve el caso sin código.
        r = self.hablar("wa:573009999999", "hola", "si", "3", "CER-2026-0027")
        self.assertIn("código de acceso", textos(r))
        r = self.hablar("wa:573009999999", "0000")
        self.assertIn("no coinciden", textos(r))
        r = self.hablar("wa:573009999999", "7310")
        self.assertIn("Personería", textos(r))

    def test_consulta_por_celular_titular(self):
        r = self.hablar("wa:573100002010", "hola", "si", "3", "CER-2026-0010")
        self.assertIn("plazo venció", textos(r))
        r = self.hablar("wa:573100002010", "tutela")
        self.assertIn("acción de tutela", textos(r).lower())

    def test_borrar(self):
        self.hablar("wa:573000000005", "hola", "si")
        r = self.hablar("wa:573000000005", "borrar")
        self.assertIn("Borré", textos(r))
        r = self.hablar("wa:573000000005", "1")
        self.assertIn("permiso", textos(r))

    def test_carta(self):
        r = self.hablar("web:abc", "hola", "si", "4", "Se dio traslado por competencia a la Secretaría")
        self.assertIn("otra oficina", textos(r))


class TestServicios(unittest.TestCase):
    def test_plazo_pqr(self):
        self.assertEqual(pqr.plazo_para("Copia del acta de conciliación"), 10)
        self.assertEqual(pqr.plazo_para("Requisitos para pedir una cita"), 15)

    def test_carta_glosario(self):
        r = cartas.explicar("Se notifica la providencia. Tiene un término de 5 días.")
        self.assertTrue(r["terminos"])
        self.assertIn("5 días", r["sencillo"])


class TestWhatsApp(unittest.TestCase):
    def test_botones_y_listas(self):
        botones = client.a_payload("57300", {"texto": "x", "opciones": [{"id": "a", "titulo": "A"}]})
        self.assertEqual(botones["interactive"]["type"], "button")
        lista = client.a_payload("57300", {"texto": "x", "opciones": [{"id": str(i), "titulo": "T" * 40}
                                                                       for i in range(6)]})
        self.assertEqual(lista["interactive"]["type"], "list")
        self.assertLessEqual(len(lista["interactive"]["action"]["sections"][0]["rows"][0]["title"]), 24)

    def test_firma(self):
        cuerpo = b'{"a":1}'
        firma = "sha256=" + hmac.new(b"secreto", cuerpo, hashlib.sha256).hexdigest()
        self.assertTrue(webhook.firma_valida(cuerpo, firma, "secreto"))
        self.assertFalse(webhook.firma_valida(cuerpo, "sha256=000", "secreto"))

    def test_extraer_interactivo(self):
        evento = {"entry": [{"changes": [{"value": {"messages": [
            {"id": "m1", "from": "573001112233", "type": "interactive",
             "interactive": {"type": "button_reply", "button_reply": {"id": "si", "title": "Sí"}}}]}}]}]}
        self.assertEqual(webhook.extraer_mensajes(evento), [("m1", "573001112233", "si")])

    def test_verificacion(self):
        from server.config import CONFIG
        ok = webhook.verificar_suscripcion({"hub.mode": "subscribe", "hub.verify_token": CONFIG.wa_verify_token,
                                            "hub.challenge": "123"})
        self.assertEqual(ok, "123")
        self.assertIsNone(webhook.verificar_suscripcion({"hub.mode": "subscribe", "hub.verify_token": "x"}))


if __name__ == "__main__":
    unittest.main()
