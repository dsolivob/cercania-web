/* ==========================================================================
   Motor del chatbot (versión local para el simulador de WhatsApp).
   Espejo de server/bot/engine.py. Cuando la página la sirve el backend
   (py server/app.py), el simulador usa el motor de Python por /api/chat;
   abierto como archivo, usa este.
   ========================================================================== */
(function (C) {
  'use strict';

  const D = C.data;
  const N = C.nlu;
  const op = (id, titulo, descripcion = '') => ({ id, titulo, descripcion });
  const msg = (texto, opciones = [], boton = 'Ver opciones') => ({ texto: texto.trim(), opciones, boton_lista: boton });
  const corto = (t, n = 24) => (t.length <= n ? t : t.slice(0, n - 1).trimEnd() + '…');
  const respuesta = (n) => D.respuestas.find((r) => r.caso === n);

  const MENU = [
    ['1', 'Contar mi problema', 'Te oriento paso a paso'],
    ['2', 'Pedir documentos', 'Derecho de petición (PQR)'],
    ['3', 'Consultar mi caso', 'Estado y plazos'],
    ['4', 'Entender una carta', 'Te la explico en palabras simples'],
    ['5', '¿Dónde queda?', 'Sedes y horarios'],
    ['6', 'Hablar con alguien', 'Una persona del equipo'],
  ];
  const GRUPOS = [
    ['g1', 'Familia y cuota', ['Alimentos', 'Familia']],
    ['g2', 'Arriendo y vivienda', ['Arriendo']],
    ['g3', 'Deudas y préstamos', ['Deuda']],
    ['g4', 'Vecinos', ['Convivencia']],
    ['g5', 'Trabajo', ['Trabajo']],
    ['g6', 'Salud y EPS', ['Salud']],
    ['g7', 'Un familiar detenido', ['Penal']],
    ['g8', 'Una compra o garantía', ['Consumo']],
  ];
  const MENU_PAL = new Set(['menu', 'inicio', 'volver', 'empezar', 'hola', 'buenas', 'buenos dias', 'buenas tardes']);
  const URG_PAL = new Set(['urgente', 'peligro', 'emergencia', 'auxilio', 'ayuda urgente', 'sos']);
  const BORRAR_PAL = new Set(['borrar', 'borrar mis datos', 'eliminar', 'salir']);
  const ESTADOS = { en_espera: 'Esperando respuesta', cita_programada: 'Cita programada', vencido: 'Plazo vencido sin respuesta', respondido: 'La entidad respondió', resuelto: 'Resuelto', por_presentar: 'Listo para presentar' };

  function crearMotor() {
    let s;
    const reiniciar = () => (s = { estado: 'inicio', consentimiento: false, datos: {}, intentos: 0 });
    reiniciar();

    const menu = (saludo = '') => {
      Object.assign(s, { estado: 'menu', datos: {}, intentos: 0 });
      return [msg(`${saludo ? saludo + '\n\n' : ''}¿Qué necesitas hoy? Elige una opción o escribe el número.`, MENU.map(([i, t, d]) => op(i, t, d)))];
    };

    const bienvenida = () => {
      s.estado = 'consentimiento';
      return [
        msg('¡Hola! 👋 Soy *cercanIA*. Te escucho, te oriento y te acompaño con tu problema legal. Es gratis.\n\nSi estás en peligro, llama ya al *123*.'),
        msg('Para ayudarte necesito usar lo que me cuentes. Solo lo uso para orientarte, no lo vendo ni lo comparto sin tu permiso (Ley 1581 de 2012). Puedes escribir *BORRAR* cuando quieras.\n\n¿Me das permiso?', [op('si', 'Sí, acepto'), op('no', 'Prefiero no')]),
      ];
    };

    const urgencia = (seguir = false) => {
      const lineas = D.intenciones.lineas_urgencia.map((l) => `📞 *${l.numero}* — ${l.nombre}`).join('\n');
      if (seguir) s.estado = 'pos_urgencia';
      return [msg(`🚨 *Tu seguridad es lo primero.*\nSi estás en peligro ahora, llama:\n\n${lineas}\n\nNo borres mensajes ni fotos de amenazas. No guardo esta parte de la conversación.\nCuando estés a salvo, seguimos con tu caso.`,
        [...(seguir ? [op('salvo', 'Ya estoy a salvo')] : []), op('menu', 'Ir al menú')])];
    };

    const preguntarGrupo = (texto) => { s.estado = 'grupo'; return [msg(texto, GRUPOS.map(([i, t]) => op(i, t)), 'Elegir tema')]; };

    const orientacion = () => {
      const c = respuesta(s.datos.caso);
      s.estado = 'resultado';
      const lugar = D.lugares[c.adonde_ir] || {};
      const docs = c.documentos_en_orden.map((d) => `${d.orden}. ${d.documento}`).join('\n');
      const out = [];
      if (c.hay_peligro) out.push(msg('⚠️ *Primero tu seguridad.* Si estás en peligro ahora, llama al *123*. Mujeres: línea *155* (24 horas). Niños en riesgo: *141*.'));
      out.push(
        msg(`🧭 *${c.titulo}*\n\n${c.pantalla.parrafo_principal}`),
        msg(`📄 *Lleva estos papeles, en este orden:*\n${docs}\n\n${c.como_llevarlos}`),
        msg(`📍 *Adónde ir:* ${lugar.nombre || c.adonde_ir}\n${lugar.texto || ''}\n\n_${c.cierre}_`, [op('mas', 'Entender mejor'), op('pqr', 'Me falta un papel'), op('menu', 'Menú')]),
      );
      return out;
    };

    const pqrInicio = (paraQue = '') => {
      s.estado = 'pqr_tipo';
      s.datos = paraQue ? { sugerido: paraQue } : {};
      return [msg('Vamos a pedir el documento o la información que te falta con un *derecho de petición*. Es gratis y la entidad debe responderte.\n\n¿Quién tiene ese papel?',
        [op('masc', 'Conciliación', 'Centro de conciliación, Casa de Justicia, consultorio'), op('judicial', 'Un juzgado', 'Juzgado u oficina de la Rama Judicial')])];
    };

    const preguntarPara = () => {
      s.estado = 'pqr_para';
      return s.datos.sugerido
        ? [msg(`¿Para qué lo necesitas?\n\nPuedo escribir: _para mi caso «${s.datos.sugerido}»_.`, [op('usar', 'Sí, escribe eso')])]
        : [msg('¿Para qué lo necesitas? Dilo con tus palabras.\n_Ejemplo: para cobrar las cuotas que me deben_')];
    };

    const lugares = () => {
      s.estado = 'lugares';
      return [msg('¿Qué lugar buscas?', Object.entries(D.lugares).slice(0, 10).map(([k, v]) => op(k, corto(v.nombre.split(',')[0]), v.nombre)), 'Ver lugares')];
    };

    const mostrarCaso = (caso) => {
      s.estado = 'caso';
      s.datos.casoObj = caso;
      const p = C.fechas.resumenPlazo(caso);
      const eventos = caso.eventos.slice(-4).map((e) => `• ${e.fecha} — ${e.titulo}`).join('\n');
      let texto = `📁 *${caso.radicado}*\n${caso.tema}\n🏛️ ${caso.entidad}\n\n*Estado:* ${ESTADOS[caso.estado] || caso.estado}\n\n${eventos}`;
      const opciones = [op('menu', 'Menú')];
      if (p.aplica) {
        if (p.vencido) {
          texto += `\n\n⏰ *El plazo venció* el ${p.fecha_limite}. Todavía no sabemos si llegó una respuesta. Si no te respondieron, puedes pedir protección con una *acción de tutela*.`;
          opciones.unshift(op('tutela', 'Preparar tutela'));
        } else {
          texto += `\n\n⏳ Quedan *${p.restantes} días hábiles* (fecha límite estimada: ${p.fecha_limite}).`;
        }
      }
      return [msg(texto, opciones)];
    };

    const E = {
      consentimiento(e, n) {
        if (['si', '1', 'si acepto', 'acepto', 'dale', 'ok'].includes(n)) { s.consentimiento = true; return menu('Gracias por confiar. Vamos con calma, paso a paso.'); }
        if (['no', '2', 'prefiero no'].includes(n)) {
          s.estado = 'sin_permiso';
          return [msg('Está bien, lo respeto. Sin datos tuyos igual puedo mostrarte sedes y líneas de ayuda.', [op('5', '¿Dónde queda?'), op('urgente', 'Ayuda urgente'), op('si', 'Ya acepto')])];
        }
        return [msg('Responde *Sí* o *No*, por favor.', [op('si', 'Sí, acepto'), op('no', 'Prefiero no')])];
      },
      sin_permiso(e, n) {
        if (['si', 'ya acepto', 'acepto'].includes(n)) return E.consentimiento(e, 'si');
        if (['5', 'donde queda'].includes(n)) return lugares();
        return [msg('Sin tu permiso solo puedo mostrarte sedes y líneas de ayuda.', [op('5', '¿Dónde queda?'), op('urgente', 'Ayuda urgente'), op('si', 'Ya acepto')])];
      },
      menu(e, n) {
        const destino = { 1: 'relato', 2: 'pqr', 3: 'consulta', 4: 'carta', 5: 'lugares', 6: 'humano' }[n];
        if (!destino) {
          if (n.split(' ').length >= 3) { s.estado = 'relato'; return E.relato(e, n); }
          return menu('No te entendí bien.');
        }
        if (destino === 'relato') { s.estado = 'relato'; return [msg('Cuéntame con tus palabras qué pasó, en uno o dos mensajes.\n\n_Ejemplo: «El papá de mi hijo no le da la cuota desde hace meses»._')]; }
        if (destino === 'pqr') return pqrInicio();
        if (destino === 'consulta') { s.estado = 'consulta_radicado'; return [msg('Escribe el número de tu caso. Empieza por *CER*.\n_Ejemplo: CER-2026-0027_')]; }
        if (destino === 'carta') { s.estado = 'carta'; return [msg('Copia y pega aquí el texto de la carta o del mensaje que te llegó. Te lo explico en palabras simples.')]; }
        if (destino === 'lugares') return lugares();
        s.estado = 'humano';
        return [msg('🤝 Le aviso a una persona del equipo para que te escriba por aquí, de lunes a viernes de 8:00 a. m. a 5:00 p. m.\n\nSi necesitas ayuda ya: Defensoría del Pueblo, línea gratis *01 8000 914 814*.\n\nEscribe *MENÚ* para volver.')];
      },
      relato(e, n) {
        if (n.length < 6) return [msg('Cuéntame un poco más, con una o dos frases.')];
        const r = N.clasificar(e);
        if (r.peligro) return urgencia(true);
        if (!r.ranking.length) return preguntarGrupo('Quiero entenderte bien. ¿Con qué tiene que ver tu problema?');
        const c = respuesta(r.ranking[0].caso);
        s.datos.caso = c.caso;
        s.estado = 'confirmar';
        return [msg(`Esto fue lo que entendí:\n\n*${c.titulo}*\n\n¿Es así?`, [op('si', 'Sí, es eso'), op('no', 'No, es otra cosa')])];
      },
      grupo(e, n) {
        let g = GRUPOS.find(([i, t]) => i === n || N.normalizar(t) === n);
        if (!g && /^\d+$/.test(n) && +n >= 1 && +n <= GRUPOS.length) g = GRUPOS[+n - 1];
        if (!g) return preguntarGrupo('Elige una de las opciones, por favor.');
        const opciones = D.respuestas.filter((r) => g[2].includes(r.grupo)).slice(0, 10);
        s.estado = 'elegir_caso';
        s.datos.opciones = opciones.map((r) => r.caso);
        return [msg('¿Cuál se parece más a lo que te pasa?', opciones.map((r) => op(`c${r.caso}`, corto(r.titulo), r.titulo)), 'Elegir')];
      },
      elegir_caso(e, n) {
        const ids = s.datos.opciones || [];
        let id = /^c\d+$/.test(n) ? +n.slice(1) : /^\d+$/.test(n) ? ids[+n - 1] : null;
        if (!ids.includes(id)) return [msg('Elige una opción de la lista, por favor.')];
        s.datos.caso = id;
        return orientacion();
      },
      confirmar(e, n) {
        if (['si', '1', 'si es eso', 'correcto'].includes(n)) return orientacion();
        return preguntarGrupo('Gracias por corregirme. ¿Con qué tiene que ver tu problema?');
      },
      resultado(e, n) {
        const c = respuesta(s.datos.caso);
        if (['mas', '1', 'entender mejor'].includes(n)) return [msg(c.pantalla.boton_entender_mejor, [op('noresuelven', 'Si no me resuelven'), op('pqr', 'Me falta un papel'), op('menu', 'Menú')])];
        if (['noresuelven', 'si no me resuelven'].includes(n)) {
          const extra = c.si_no_resuelven.lugares.filter((k) => D.lugares[k]).map((k) => `• *${D.lugares[k].nombre}*\n${D.lugares[k].texto}`).join('\n\n');
          return [msg(`${c.si_no_resuelven.texto}\n\n${extra}`, [op('menu', 'Menú')])];
        }
        if (['pqr', '2', 'me falta un papel'].includes(n)) return pqrInicio(c.titulo);
        return [msg('Elige una opción.', [op('mas', 'Entender mejor'), op('pqr', 'Me falta un papel'), op('menu', 'Menú')])];
      },
      pqr_tipo(e, n) {
        const tipo = { masc: 'masc', 1: 'masc', conciliacion: 'masc', judicial: 'judicial', 2: 'judicial', 'un juzgado': 'judicial', juzgado: 'judicial' }[n];
        if (!tipo) return pqrInicio(s.datos.sugerido || '');
        s.datos.tipo = tipo;
        s.estado = 'pqr_entidad';
        return [msg(`Escribe el nombre de la entidad.\n_Ejemplo: ${tipo === 'masc' ? 'Centro de Conciliación de la Personería de Bogotá' : 'Juzgado 3 de Familia de Bogotá'}_`)];
      },
      pqr_entidad(e, n) {
        if (n.length < 4) return [msg('Escribe el nombre completo de la entidad, por favor.')];
        s.datos.entidad = e.slice(0, 120);
        s.estado = 'pqr_documento';
        const docs = C.legal.DOCUMENTOS[s.datos.tipo];
        return [msg('¿Qué necesitas que te entreguen?', [...docs.map((d, i) => op(`d${i + 1}`, corto(d), d)), op('otro', 'Otra cosa')], 'Elegir')];
      },
      pqr_documento(e, n) {
        const docs = C.legal.DOCUMENTOS[s.datos.tipo];
        if (n === 'otro' || n === String(docs.length + 1)) { s.estado = 'pqr_documento_otro'; return [msg('Escribe qué documento o información necesitas.')]; }
        const i = /^d\d+$/.test(n) ? +n.slice(1) : /^\d+$/.test(n) ? +n : 0;
        if (i < 1 || i > docs.length) return [msg('Elige una opción de la lista, por favor.')];
        s.datos.documento = docs[i - 1];
        return preguntarPara();
      },
      pqr_documento_otro(e, n) {
        if (n.length < 4) return [msg('Cuéntame un poco más qué necesitas.')];
        s.datos.documento = e.slice(0, 200);
        return preguntarPara();
      },
      pqr_para(e, n) {
        if (n === 'usar' && s.datos.sugerido) s.datos.paraQue = `adelantar mi caso sobre ${s.datos.sugerido.toLowerCase()}`;
        else if (n.length < 4) return [msg('Escribe para qué lo necesitas, por favor.')];
        else s.datos.paraQue = e.slice(0, 300);
        s.estado = 'pqr_nombre';
        return [msg('¿Cuál es tu nombre completo? Va en el escrito.')];
      },
      pqr_nombre(e, n) {
        if (n.split(' ').length < 2) return [msg('Escribe tu nombre y apellido, por favor.')];
        s.datos.nombre = e.replace(/\b\p{L}/gu, (l) => l.toUpperCase()).slice(0, 80);
        s.estado = 'pqr_cedula';
        return [msg('¿Cuál es tu número de cédula? Solo los números.')];
      },
      pqr_cedula(e) {
        const ced = e.replace(/\D/g, '');
        if (ced.length < 5 || ced.length > 11) return [msg('Ese número no parece una cédula. Escríbelo sin puntos, por favor.')];
        s.datos.cedula = Number(ced).toLocaleString('es-CO');
        s.estado = 'pqr_contacto';
        return [msg('¿A qué correo o dirección te deben responder?')];
      },
      pqr_contacto(e, n) {
        if (n.length < 5) return [msg('Escribe un correo o una dirección, por favor.')];
        s.datos.contacto = e.slice(0, 120);
        s.estado = 'pqr_confirmar';
        const d = s.datos;
        return [msg(`Revisa, por favor:\n\n• *Para:* ${d.entidad}\n• *Pides:* ${d.documento}\n• *Para qué:* ${d.paraQue}\n• *A nombre de:* ${d.nombre}, C.C. ${d.cedula}\n• *Respuesta a:* ${d.contacto}\n\nLa entidad tiene *${C.legal.plazoPara(d.documento)} días hábiles* para responder.\n\nUsaré estos datos solo para redactar tu escrito.`,
          [op('generar', 'Generar escrito'), op('corregir', 'Corregir'), op('menu', 'Cancelar')])];
      },
      pqr_confirmar(e, n) {
        if (['corregir', '2'].includes(n)) return pqrInicio(s.datos.sugerido || '');
        if (!['generar', '1', 'generar escrito'].includes(n)) return [msg('Elige *Generar escrito* o *Corregir*.', [op('generar', 'Generar escrito'), op('corregir', 'Corregir'), op('menu', 'Cancelar')])];
        const d = s.datos;
        const doc = C.legal.redactar({ tipo: d.tipo, entidad: d.entidad, documento: d.documento, paraQue: d.paraQue, nombre: d.nombre, cedula: d.cedula, contacto: d.contacto });
        const caso = C.store.crearCaso({ tema: `Derecho de petición: ${d.documento.toLowerCase()}`, entidad: d.entidad, tipo: 'pqr_documentos', plazo: doc.plazo });
        s.estado = 'menu';
        return [
          msg(`✍️ *Tu derecho de petición (borrador)*\n\n\`\`\`${doc.escrito}\`\`\``),
          msg(`*En palabras simples:* ${doc.facil}`),
          msg(`✅ Lo guardé en *Mi Pasaporte*.\n\nNúmero: *${caso.radicado}*\nCódigo de acceso: *${caso.codigo}*\n\n*Ahora tú lo presentas* por el correo o la ventanilla oficial de la entidad. Abrir un enlace no cuenta como entrega: pide siempre el número de recibido. Para ver cuántos días quedan, escribe *3* en el menú.`, [op('menu', 'Menú')]),
        ];
      },
      consulta_radicado(e) {
        const rad = e.trim().toUpperCase().replace(/\s/g, '');
        if (!rad.startsWith('CER')) return [msg('El número empieza por *CER*. _Ejemplo: CER-2026-0027_')];
        s.datos.radicado = rad;
        s.estado = 'consulta_codigo';
        return [msg('Para cuidar tu información, escribe el *código de acceso* de 4 números que te dimos.')];
      },
      consulta_codigo(e, n) {
        const caso = C.store.consultar(s.datos.radicado || '', n);
        if (caso) return mostrarCaso(caso);
        s.intentos++;
        if (s.intentos >= 3) return menu('No pude verificar el caso. Por seguridad volvemos al menú. Si perdiste tu código, elige *Hablar con alguien*.');
        return [msg('El número o el código no coinciden. Revisa e inténtalo de nuevo.')];
      },
      caso(e, n) {
        if (['tutela', '1', 'preparar tutela'].includes(n) && s.datos.casoObj) {
          return [msg(`⚖️ *Borrador de acción de tutela*\n\n\`\`\`${C.legal.tutela(s.datos.casoObj)}\`\`\``),
            msg('Revísalo con calma. Una tutela no necesita abogado. Puedes presentarla en la oficina judicial de reparto o en línea. Un consultorio jurídico te ayuda gratis a revisarla.', [op('menu', 'Menú')])];
        }
        return menu();
      },
      carta(e, n) {
        if (n.length < 8) return [msg('Pega el texto completo de la carta, por favor.')];
        const r = C.legal.explicarCarta(e);
        s.estado = 'menu';
        let texto = `📨 *En palabras simples:*\n${r.sencillo}`;
        if (r.terminos.length) texto += `\n\n*Palabras difíciles:*\n${r.terminos.slice(0, 5).map((t) => `• *${t.palabra}*: ${t.significa}`).join('\n')}`;
        texto += '\n\n_No invento fechas ni números. Si algo no está claro, confirmemos con una persona._';
        return [msg(texto, [op('6', 'Hablar con alguien'), op('menu', 'Menú')])];
      },
      lugares(e, n) {
        const claves = Object.keys(D.lugares);
        let clave = e.trim().toUpperCase();
        if (/^\d+$/.test(n) && +n >= 1 && +n <= claves.length) clave = claves[+n - 1];
        const lugar = D.lugares[clave];
        if (!lugar) return lugares();
        s.estado = s.consentimiento ? 'menu' : 'sin_permiso';
        return [msg(`📍 *${lugar.nombre}*\n${lugar.texto}\n\n_Fuente: ${lugar.fuente}_`, [op('menu', 'Menú')])];
      },
      humano() { return [msg('Ya avisé al equipo. Te escribirán pronto por este chat. Escribe *MENÚ* si quieres seguir conmigo.')]; },
      pos_urgencia(e, n) {
        if (['salvo', '1', 'ya estoy a salvo'].includes(n)) return preguntarGrupo('Me alegra. ¿Con qué tiene que ver tu problema?');
        return menu();
      },
    };

    function responder(texto) {
      const e = String(texto || '').trim();
      const n = N.normalizar(e);
      if (URG_PAL.has(n)) return urgencia();
      if (BORRAR_PAL.has(n)) { reiniciar(); return [msg('Listo. Borré esta conversación de la memoria de cercanIA. Si quieres volver, escribe *Hola*.')]; }
      if (MENU_PAL.has(n) || s.estado === 'inicio') return s.consentimiento ? menu() : bienvenida();
      if (['relato', 'carta', 'pqr_para'].includes(s.estado) && N.hayPeligro(e)) return urgencia(true);
      const fn = E[s.estado];
      return fn ? fn(e, n) : menu();
    }

    return { responder, reiniciar };
  }

  C.bot = { crearMotor };
})(window.Cercania);
