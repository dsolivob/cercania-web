"""Motor conversacional de cercanIA para WhatsApp (y para el simulador de la web).

Máquina de estados por conversación. Cada llamada a `Motor.responder()` recibe el texto (o el id del
botón pulsado) y devuelve una lista de mensajes con opciones. El canal (WhatsApp o web) decide cómo
dibujar esas opciones: botones (≤3), lista (≤10) o texto numerado.

Principios tomados de la documentación del equipo:
- Una pregunta por mensaje, trato de «tú», frases cortas.
- Permiso explícito antes de recibir el relato (Ley 1581 de 2012).
- La urgencia se prioriza en cualquier paso.
- La consulta de un caso exige titularidad (mismo celular o código).
- Nunca se envía ni se radica nada a nombre de la persona sin integración autorizada.
"""
from __future__ import annotations

import threading
import time
from dataclasses import dataclass, field
from datetime import date

from server.bot import nlu
from server.services import casos as casos_srv
from server.services import cartas as cartas_srv
from server.services import datos, pqr

MENU = [
    ("1", "Contar mi problema", "Te oriento paso a paso"),
    ("2", "Pedir documentos", "Derecho de petición (PQR)"),
    ("3", "Consultar mi caso", "Estado y plazos"),
    ("4", "Entender una carta", "Te la explico en palabras simples"),
    ("5", "¿Dónde queda?", "Sedes y horarios"),
    ("6", "Hablar con alguien", "Una persona del equipo"),
]

GRUPOS = [
    ("g1", "Familia y cuota", ["Alimentos", "Familia"]),
    ("g2", "Arriendo y vivienda", ["Arriendo"]),
    ("g3", "Deudas y préstamos", ["Deuda"]),
    ("g4", "Vecinos", ["Convivencia"]),
    ("g5", "Trabajo", ["Trabajo"]),
    ("g6", "Salud y EPS", ["Salud"]),
    ("g7", "Un familiar detenido", ["Penal"]),
    ("g8", "Una compra o garantía", ["Consumo"]),
]

PALABRAS_MENU = {"menu", "inicio", "volver", "empezar", "hola", "buenas", "buenos dias", "buenas tardes"}
PALABRAS_URGENCIA = {"urgente", "peligro", "emergencia", "auxilio", "ayuda urgente", "sos"}
PALABRAS_BORRAR = {"borrar", "borrar mis datos", "eliminar", "salir"}


def _op(id_: str, titulo: str, descripcion: str = "") -> dict:
    return {"id": id_, "titulo": titulo, "descripcion": descripcion}


def _msg(texto: str, opciones: list[dict] | None = None, boton_lista: str = "Ver opciones") -> dict:
    return {"texto": texto.strip(), "opciones": opciones or [], "boton_lista": boton_lista}


@dataclass
class Sesion:
    id: str
    canal: str
    celular: str | None
    estado: str = "inicio"
    consentimiento: bool = False
    datos: dict = field(default_factory=dict)
    intentos: int = 0
    actividad: float = field(default_factory=time.time)


class Motor:
    def __init__(self, registro: casos_srv.RegistroCasos | None = None, minutos_sesion: int = 30) -> None:
        self.registro = registro or casos_srv.REGISTRO
        self.ttl = minutos_sesion * 60
        self._sesiones: dict[str, Sesion] = {}
        self._lock = threading.Lock()

    # ------------------------------------------------------------------ sesiones
    def _sesion(self, sid: str) -> Sesion:
        ahora = time.time()
        with self._lock:
            for k in [k for k, s in self._sesiones.items() if ahora - s.actividad > self.ttl]:
                del self._sesiones[k]
            s = self._sesiones.get(sid)
            if not s:
                canal, _, ident = sid.partition(":")
                s = Sesion(id=sid, canal=canal, celular=ident if canal == "wa" else None)
                self._sesiones[sid] = s
            s.actividad = ahora
            return s

    def olvidar(self, sid: str) -> None:
        with self._lock:
            self._sesiones.pop(sid, None)

    # ------------------------------------------------------------------ entrada principal
    def responder(self, sid: str, texto: str, hoy: date | None = None) -> list[dict]:
        s = self._sesion(sid)
        entrada = (texto or "").strip()
        norm = nlu.normalizar(entrada)
        hoy = hoy or date.today()

        # Comandos globales, disponibles en cualquier paso.
        if norm in PALABRAS_URGENCIA:
            return self._urgencia(s)
        if norm in PALABRAS_BORRAR:
            self.olvidar(sid)
            return [_msg("Listo. Borré esta conversación de la memoria de cercanIA. "
                         "Si quieres volver, escribe *Hola*.")]
        if norm in PALABRAS_MENU or s.estado == "inicio":
            if s.consentimiento:
                return self._menu(s)
            return self._bienvenida(s)

        # Prioridad a la seguridad en los pasos donde la persona escribe libremente.
        if s.estado in {"relato", "carta", "pqr_para"} and nlu.hay_peligro(entrada):
            s.datos["texto_peligro"] = True
            return self._urgencia(s, seguir=True)

        manejador = getattr(self, f"_e_{s.estado}", None)
        if not manejador:
            return self._menu(s)
        return manejador(s, entrada, norm, hoy)

    # ------------------------------------------------------------------ bienvenida y permiso
    def _bienvenida(self, s: Sesion) -> list[dict]:
        s.estado = "consentimiento"
        return [
            _msg("¡Hola! 👋 Soy *cercanIA*. Te escucho, te oriento y te acompaño con tu problema legal. "
                 "Es gratis.\n\nSi estás en peligro, llama ya al *123*."),
            _msg("Para ayudarte necesito usar lo que me cuentes. Solo lo uso para orientarte, no lo vendo "
                 "ni lo comparto sin tu permiso (Ley 1581 de 2012). Puedes escribir *BORRAR* cuando quieras.\n\n"
                 "¿Me das permiso?",
                 [_op("si", "Sí, acepto"), _op("no", "Prefiero no")]),
        ]

    def _e_consentimiento(self, s, entrada, norm, hoy):
        if norm in {"si", "1", "si acepto", "acepto", "dale", "ok"}:
            s.consentimiento = True
            return self._menu(s, saludo="Gracias por confiar. Vamos con calma, paso a paso.")
        if norm in {"no", "2", "prefiero no"}:
            s.estado = "sin_permiso"
            return [_msg("Está bien, lo respeto. Sin datos tuyos igual puedo mostrarte sedes y líneas de ayuda.",
                         [_op("5", "¿Dónde queda?"), _op("urgente", "Ayuda urgente"), _op("si", "Ya acepto")])]
        return [_msg("Responde *Sí* o *No*, por favor.", [_op("si", "Sí, acepto"), _op("no", "Prefiero no")])]

    def _e_sin_permiso(self, s, entrada, norm, hoy):
        if norm in {"si", "ya acepto", "acepto"}:
            return self._e_consentimiento(s, entrada, "si", hoy)
        if norm in {"5", "donde queda"}:
            return self._lugares(s)
        return [_msg("Sin tu permiso solo puedo mostrarte sedes y líneas de ayuda.",
                     [_op("5", "¿Dónde queda?"), _op("urgente", "Ayuda urgente"), _op("si", "Ya acepto")])]

    # ------------------------------------------------------------------ menú
    def _menu(self, s: Sesion, saludo: str = "") -> list[dict]:
        s.estado, s.datos, s.intentos = "menu", {}, 0
        texto = (saludo + "\n\n" if saludo else "") + "¿Qué necesitas hoy? Elige una opción o escribe el número."
        return [_msg(texto, [_op(i, t, d) for i, t, d in MENU], boton_lista="Ver opciones")]

    def _e_menu(self, s, entrada, norm, hoy):
        eleccion = {"1": "relato", "2": "pqr", "3": "consulta", "4": "carta", "5": "lugares", "6": "humano"}
        destino = eleccion.get(norm)
        if not destino:
            # Si escribe directamente su problema, lo tomamos como relato.
            if len(norm.split()) >= 3:
                s.estado = "relato"
                return self._e_relato(s, entrada, norm, hoy)
            return self._menu(s, saludo="No te entendí bien.")
        if destino == "relato":
            s.estado = "relato"
            return [_msg("Cuéntame con tus palabras qué pasó, en uno o dos mensajes.\n\n"
                         "_Ejemplo: «El papá de mi hijo no le da la cuota desde hace meses»._")]
        if destino == "pqr":
            return self._pqr_inicio(s)
        if destino == "consulta":
            s.estado = "consulta_radicado"
            return [_msg("Escribe el número de tu caso. Empieza por *CER*.\n_Ejemplo: CER-2026-0027_")]
        if destino == "carta":
            s.estado = "carta"
            return [_msg("Copia y pega aquí el texto de la carta o del mensaje que te llegó. "
                         "Te lo explico en palabras simples.")]
        if destino == "lugares":
            return self._lugares(s)
        return self._humano(s)

    # ------------------------------------------------------------------ 1. relato y orientación
    def _e_relato(self, s, entrada, norm, hoy):
        if len(norm) < 6:
            return [_msg("Cuéntame un poco más, con una o dos frases.")]
        resultado = nlu.clasificar(entrada)
        if resultado["peligro"]:
            return self._urgencia(s, seguir=True)
        if not resultado["ranking"]:
            return self._preguntar_grupo(s, "Quiero entenderte bien. ¿Con qué tiene que ver tu problema?")
        caso = datos.respuesta(resultado["ranking"][0]["caso"])
        s.datos["caso"] = caso["caso"]
        s.estado = "confirmar"
        return [_msg(f"Esto fue lo que entendí:\n\n*{caso['titulo']}*\n\n¿Es así?",
                     [_op("si", "Sí, es eso"), _op("no", "No, es otra cosa")])]

    def _preguntar_grupo(self, s, texto):
        s.estado = "grupo"
        return [_msg(texto, [_op(i, t) for i, t, _ in GRUPOS], boton_lista="Elegir tema")]

    def _e_grupo(self, s, entrada, norm, hoy):
        grupo = next((g for g in GRUPOS if g[0] == norm or nlu.normalizar(g[1]) == norm), None)
        if not grupo and norm.isdigit() and 1 <= int(norm) <= len(GRUPOS):
            grupo = GRUPOS[int(norm) - 1]
        if not grupo:
            return self._preguntar_grupo(s, "Elige una de las opciones, por favor.")
        opciones = [r for r in datos.respuestas() if r["grupo"] in grupo[2]][:10]
        s.estado = "elegir_caso"
        s.datos["opciones_caso"] = [r["caso"] for r in opciones]
        return [_msg("¿Cuál se parece más a lo que te pasa?",
                     [_op(f"c{r['caso']}", _corto(r["titulo"]), r["titulo"]) for r in opciones],
                     boton_lista="Elegir")]

    def _e_elegir_caso(self, s, entrada, norm, hoy):
        ids = s.datos.get("opciones_caso", [])
        caso_id = None
        if norm.startswith("c") and norm[1:].isdigit():
            caso_id = int(norm[1:])
        elif norm.isdigit() and 1 <= int(norm) <= len(ids):
            caso_id = ids[int(norm) - 1]
        if caso_id not in ids:
            return [_msg("Elige una opción de la lista, por favor.")]
        s.datos["caso"] = caso_id
        return self._orientacion(s)

    def _e_confirmar(self, s, entrada, norm, hoy):
        if norm in {"si", "1", "si es eso", "correcto"}:
            return self._orientacion(s)
        return self._preguntar_grupo(s, "Gracias por corregirme. ¿Con qué tiene que ver tu problema?")

    def _orientacion(self, s: Sesion) -> list[dict]:
        caso = datos.respuesta(s.datos["caso"])
        s.estado = "resultado"
        lugar = datos.lugares().get(caso["adonde_ir"], {})
        documentos = "\n".join(f"{d['orden']}. {d['documento']}" for d in caso["documentos_en_orden"])
        mensajes = []
        if caso["hay_peligro"]:
            mensajes.append(_msg("⚠️ *Primero tu seguridad.* Si estás en peligro ahora, llama al *123*. "
                                 "Mujeres: línea *155* (24 horas). Niños en riesgo: *141*."))
        mensajes += [
            _msg(f"🧭 *{caso['titulo']}*\n\n{caso['pantalla']['parrafo_principal']}"),
            _msg(f"📄 *Lleva estos papeles, en este orden:*\n{documentos}\n\n{caso['como_llevarlos']}"),
            _msg(f"📍 *Adónde ir:* {lugar.get('nombre', caso['adonde_ir'])}\n{lugar.get('texto', '')}\n\n"
                 f"_{caso['cierre']}_",
                 [_op("mas", "Entender mejor"), _op("pqr", "Me falta un papel"), _op("menu", "Menú")]),
        ]
        return mensajes

    def _e_resultado(self, s, entrada, norm, hoy):
        caso = datos.respuesta(s.datos["caso"])
        if norm in {"mas", "1", "entender mejor"}:
            return [_msg(caso["pantalla"]["boton_entender_mejor"],
                         [_op("noresuelven", "Si no me resuelven"), _op("pqr", "Me falta un papel"),
                          _op("menu", "Menú")])]
        if norm in {"noresuelven", "si no me resuelven"}:
            lugares = datos.lugares()
            extra = "\n\n".join(f"• *{lugares[k]['nombre']}*\n{lugares[k]['texto']}"
                                for k in caso["si_no_resuelven"]["lugares"] if k in lugares)
            return [_msg(f"{caso['si_no_resuelven']['texto']}\n\n{extra}", [_op("menu", "Menú")])]
        if norm in {"pqr", "2", "me falta un papel"}:
            return self._pqr_inicio(s, para_que=caso["titulo"])
        return [_msg("Elige una opción.", [_op("mas", "Entender mejor"), _op("pqr", "Me falta un papel"),
                                           _op("menu", "Menú")])]

    # ------------------------------------------------------------------ 2. PQR de documentos
    def _pqr_inicio(self, s: Sesion, para_que: str = "") -> list[dict]:
        s.estado = "pqr_tipo"
        s.datos = {"para_que_sugerido": para_que} if para_que else {}
        return [_msg("Vamos a pedir el documento o la información que te falta con un *derecho de petición*. "
                     "Es gratis y la entidad debe responderte.\n\n¿Quién tiene ese papel?",
                     [_op("masc", "Conciliación", "Centro de conciliación, Casa de Justicia, consultorio"),
                      _op("judicial", "Un juzgado", "Juzgado u oficina de la Rama Judicial")])]

    def _e_pqr_tipo(self, s, entrada, norm, hoy):
        tipo = {"masc": "masc", "1": "masc", "conciliacion": "masc", "judicial": "judicial", "2": "judicial",
                "un juzgado": "judicial", "juzgado": "judicial"}.get(norm)
        if not tipo:
            return self._pqr_inicio(s, s.datos.get("para_que_sugerido", ""))
        s.datos["tipo"] = tipo
        s.estado = "pqr_entidad"
        ejemplo = "Centro de Conciliación de la Personería de Bogotá" if tipo == "masc" \
            else "Juzgado 3 de Familia de Bogotá"
        return [_msg(f"Escribe el nombre de la entidad.\n_Ejemplo: {ejemplo}_")]

    def _e_pqr_entidad(self, s, entrada, norm, hoy):
        if len(norm) < 4:
            return [_msg("Escribe el nombre completo de la entidad, por favor.")]
        s.datos["entidad"] = entrada[:120]
        s.estado = "pqr_documento"
        docs = pqr.DOCUMENTOS[s.datos["tipo"]]
        return [_msg("¿Qué necesitas que te entreguen?",
                     [_op(f"d{i}", _corto(d), d) for i, d in enumerate(docs, 1)] + [_op("otro", "Otra cosa")],
                     boton_lista="Elegir")]

    def _e_pqr_documento(self, s, entrada, norm, hoy):
        docs = pqr.DOCUMENTOS[s.datos["tipo"]]
        if norm == "otro" or norm == str(len(docs) + 1):
            s.estado = "pqr_documento_otro"
            return [_msg("Escribe qué documento o información necesitas.")]
        indice = int(norm[1:]) if norm.startswith("d") and norm[1:].isdigit() else \
            int(norm) if norm.isdigit() else 0
        if not 1 <= indice <= len(docs):
            return [_msg("Elige una opción de la lista, por favor.")]
        s.datos["documento"] = docs[indice - 1]
        return self._pqr_preguntar_para(s)

    def _e_pqr_documento_otro(self, s, entrada, norm, hoy):
        if len(norm) < 4:
            return [_msg("Cuéntame un poco más qué necesitas.")]
        s.datos["documento"] = entrada[:200]
        return self._pqr_preguntar_para(s)

    def _pqr_preguntar_para(self, s):
        s.estado = "pqr_para"
        sugerido = s.datos.get("para_que_sugerido")
        if sugerido:
            return [_msg(f"¿Para qué lo necesitas?\n\nPuedo escribir: _para mi caso «{sugerido}»_.",
                         [_op("usar", "Sí, escribe eso")])]
        return [_msg("¿Para qué lo necesitas? Dilo con tus palabras.\n"
                     "_Ejemplo: para cobrar las cuotas que me deben_")]

    def _e_pqr_para(self, s, entrada, norm, hoy):
        if norm == "usar" and s.datos.get("para_que_sugerido"):
            s.datos["para_que"] = f"adelantar mi caso sobre {s.datos['para_que_sugerido'].lower()}"
        elif len(norm) < 4:
            return [_msg("Escribe para qué lo necesitas, por favor.")]
        else:
            s.datos["para_que"] = entrada[:300]
        s.estado = "pqr_nombre"
        return [_msg("¿Cuál es tu nombre completo? Va en el escrito.")]

    def _e_pqr_nombre(self, s, entrada, norm, hoy):
        if len(norm.split()) < 2:
            return [_msg("Escribe tu nombre y apellido, por favor.")]
        s.datos["nombre"] = entrada.title()[:80]
        s.estado = "pqr_cedula"
        return [_msg("¿Cuál es tu número de cédula? Solo los números.")]

    def _e_pqr_cedula(self, s, entrada, norm, hoy):
        cedula = "".join(c for c in entrada if c.isdigit())
        if not 5 <= len(cedula) <= 11:
            return [_msg("Ese número no parece una cédula. Escríbelo sin puntos, por favor.")]
        s.datos["cedula"] = f"{int(cedula):,}".replace(",", ".")
        s.estado = "pqr_contacto"
        return [_msg("¿A qué correo o dirección te deben responder?")]

    def _e_pqr_contacto(self, s, entrada, norm, hoy):
        if len(norm) < 5:
            return [_msg("Escribe un correo o una dirección, por favor.")]
        s.datos["contacto"] = entrada[:120]
        s.estado = "pqr_confirmar"
        d = s.datos
        plazo = pqr.plazo_para(d["documento"])
        return [_msg(f"Revisa, por favor:\n\n• *Para:* {d['entidad']}\n• *Pides:* {d['documento']}\n"
                     f"• *Para qué:* {d['para_que']}\n• *A nombre de:* {d['nombre']}, C.C. {d['cedula']}\n"
                     f"• *Respuesta a:* {d['contacto']}\n\nLa entidad tiene *{plazo} días hábiles* para responder.\n\n"
                     "Usaré estos datos solo para redactar tu escrito.",
                     [_op("generar", "Generar escrito"), _op("corregir", "Corregir"), _op("menu", "Cancelar")])]

    def _e_pqr_confirmar(self, s, entrada, norm, hoy):
        if norm in {"corregir", "2"}:
            return self._pqr_inicio(s, s.datos.get("para_que_sugerido", ""))
        if norm not in {"generar", "1", "generar escrito"}:
            return [_msg("Elige *Generar escrito* o *Corregir*.",
                         [_op("generar", "Generar escrito"), _op("corregir", "Corregir"), _op("menu", "Cancelar")])]
        d = s.datos
        doc = pqr.redactar(tipo=d["tipo"], entidad=d["entidad"], documento=d["documento"], para_que=d["para_que"],
                           nombre=d["nombre"], cedula=d["cedula"], contacto=d["contacto"], hoy=hoy)
        caso = self.registro.crear(celular=s.celular, tema=f"Derecho de petición: {d['documento'].lower()}",
                                   entidad=d["entidad"], tipo="pqr_documentos", plazo=doc["plazo"], hoy=hoy)
        s.estado = "menu"
        return [
            _msg(f"✍️ *Tu derecho de petición (borrador)*\n\n```{doc['escrito']}```"),
            _msg(f"*En palabras simples:* {doc['facil']}"),
            _msg(f"✅ Lo guardé en *Mi Pasaporte*.\n\nNúmero: *{caso['radicado']}*\nCódigo de acceso: *{caso['codigo']}*\n\n"
                 "*Ahora tú lo presentas* por el correo o la ventanilla oficial de la entidad. "
                 "Abrir un enlace no cuenta como entrega: pide siempre el número de recibido. "
                 "Para ver cuántos días quedan, escribe *3* en el menú.",
                 [_op("menu", "Menú")]),
        ]

    # ------------------------------------------------------------------ 3. consulta de caso
    def _e_consulta_radicado(self, s, entrada, norm, hoy):
        radicado = entrada.strip().upper().replace(" ", "")
        if not radicado.startswith("CER"):
            return [_msg("El número empieza por *CER*. _Ejemplo: CER-2026-0027_")]
        s.datos["radicado"] = radicado
        caso = self.registro.consultar(radicado, celular=s.celular)
        if caso:
            return self._mostrar_caso(s, caso, hoy)
        s.estado = "consulta_codigo"
        return [_msg("Para cuidar tu información, escribe el *código de acceso* de 4 números que te dimos.")]

    def _e_consulta_codigo(self, s, entrada, norm, hoy):
        caso = self.registro.consultar(s.datos.get("radicado", ""), codigo=norm)
        if caso:
            return self._mostrar_caso(s, caso, hoy)
        s.intentos += 1
        if s.intentos >= 3:
            return self._menu(s, saludo="No pude verificar el caso. Por seguridad volvemos al menú. "
                                        "Si perdiste tu código, elige *Hablar con alguien*.")
        return [_msg("El número o el código no coinciden. Revisa e inténtalo de nuevo.")]

    def _mostrar_caso(self, s, caso, hoy):
        s.estado = "caso"
        s.datos["caso_obj"] = caso
        plazo = casos_srv.resumen_plazo(caso, hoy)
        estado = casos_srv.ESTADOS.get(caso["estado"], caso["estado"])
        eventos = "\n".join(f"• {e['fecha']} — {e['titulo']}" for e in caso["eventos"][-4:])
        texto = f"📁 *{caso['radicado']}*\n{caso['tema']}\n🏛️ {caso['entidad']}\n\n*Estado:* {estado}\n\n{eventos}"
        opciones = [_op("menu", "Menú")]
        if plazo.get("aplica"):
            if plazo["vencido"]:
                texto += (f"\n\n⏰ *El plazo venció* el {plazo['fecha_limite']}. Todavía no sabemos si llegó una "
                          "respuesta. Si no te respondieron, puedes pedir protección con una *acción de tutela*.")
                opciones.insert(0, _op("tutela", "Preparar tutela"))
            else:
                texto += (f"\n\n⏳ Quedan *{plazo['restantes']} días hábiles* (fecha límite estimada: "
                          f"{plazo['fecha_limite']}).")
        return [_msg(texto, opciones)]

    def _e_caso(self, s, entrada, norm, hoy):
        if norm in {"tutela", "1", "preparar tutela"}:
            caso = s.datos.get("caso_obj")
            if not caso:
                return self._menu(s)
            return [_msg(f"⚖️ *Borrador de acción de tutela*\n\n```{pqr.borrador_tutela(caso, hoy)}```"),
                    _msg("Revísalo con calma. Una tutela no necesita abogado. Puedes presentarla en la oficina "
                         "judicial de reparto o en línea. Un consultorio jurídico te ayuda gratis a revisarla.",
                         [_op("menu", "Menú")])]
        return self._menu(s)

    # ------------------------------------------------------------------ 4. cartas
    def _e_carta(self, s, entrada, norm, hoy):
        if len(norm) < 8:
            return [_msg("Pega el texto completo de la carta, por favor.")]
        r = cartas_srv.explicar(entrada)
        terminos = "\n".join(f"• *{t['palabra']}*: {t['significa']}" for t in r["terminos"][:5])
        s.estado = "menu"
        texto = f"📨 *En palabras simples:*\n{r['sencillo']}"
        if terminos:
            texto += f"\n\n*Palabras difíciles:*\n{terminos}"
        texto += "\n\n_No invento fechas ni números. Si algo no está claro, confirmemos con una persona._"
        return [_msg(texto, [_op("6", "Hablar con alguien"), _op("menu", "Menú")])]

    # ------------------------------------------------------------------ 5. lugares
    def _lugares(self, s):
        s.estado = "lugares"
        lugares = datos.lugares()
        return [_msg("¿Qué lugar buscas?",
                     [_op(k, _corto(v["nombre"].split(",")[0]), v["nombre"]) for k, v in list(lugares.items())[:10]],
                     boton_lista="Ver lugares")]

    def _e_lugares(self, s, entrada, norm, hoy):
        lugares = datos.lugares()
        claves = list(lugares)
        clave = entrada.strip().upper()
        if norm.isdigit() and 1 <= int(norm) <= len(claves):
            clave = claves[int(norm) - 1]
        lugar = lugares.get(clave)
        if not lugar:
            return self._lugares(s)
        s.estado = "menu" if s.consentimiento else "sin_permiso"
        return [_msg(f"📍 *{lugar['nombre']}*\n{lugar['texto']}\n\n_Fuente: {lugar['fuente']}_",
                     [_op("menu", "Menú")])]

    # ------------------------------------------------------------------ 6. humano y urgencia
    def _humano(self, s):
        s.estado = "humano"
        return [_msg("🤝 Le aviso a una persona del equipo para que te escriba por aquí, de lunes a viernes de "
                     "8:00 a. m. a 5:00 p. m.\n\nSi necesitas ayuda ya: Defensoría del Pueblo, línea gratis "
                     "*01 8000 914 814*.\n\nEscribe *MENÚ* para volver.")]

    def _e_humano(self, s, entrada, norm, hoy):
        return [_msg("Ya avisé al equipo. Te escribirán pronto por este chat. Escribe *MENÚ* si quieres seguir conmigo.")]

    def _urgencia(self, s, seguir: bool = False):
        lineas = "\n".join(f"📞 *{l['numero']}* — {l['nombre']}" for l in datos.intenciones()["lineas_urgencia"])
        opciones = [_op("menu", "Ir al menú")]
        if seguir:
            s.estado = "pos_urgencia"
        return [_msg(f"🚨 *Tu seguridad es lo primero.*\nSi estás en peligro ahora, llama:\n\n{lineas}\n\n"
                     "No borres mensajes ni fotos de amenazas. No guardo esta parte de la conversación.\n"
                     "Cuando estés a salvo, seguimos con tu caso.",
                     ([_op("salvo", "Ya estoy a salvo")] if seguir else []) + opciones)]

    def _e_pos_urgencia(self, s, entrada, norm, hoy):
        if norm in {"salvo", "1", "ya estoy a salvo"}:
            return self._preguntar_grupo(s, "Me alegra. ¿Con qué tiene que ver tu problema?")
        return self._menu(s)


def _corto(texto: str, limite: int = 24) -> str:
    return texto if len(texto) <= limite else texto[: limite - 1].rstrip() + "…"
