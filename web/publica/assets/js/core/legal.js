/* ==========================================================================
   Contenido legal compartido por la web y el simulador del bot:
   derecho de petición (Ley 1755 de 2015), tutela y explicación de cartas.
   Espejo de server/services/pqr.py y server/services/cartas.py.
   ========================================================================== */
(function (C) {
  'use strict';

  const { fechas } = C;

  const DOCUMENTOS = {
    masc: ['Copia del acta de conciliación', 'Constancia de no acuerdo', 'Certificado de inasistencia', 'Estado de mi solicitud de conciliación', 'Requisitos para pedir una cita'],
    judicial: ['Estado de mi proceso', 'Acceso al expediente digital', 'Copia de una providencia (decisión del juez)', 'Certificación del proceso', 'Información sobre una audiencia'],
  };
  const ENTIDADES = {
    masc: ['Centro de Conciliación de la Personería de Bogotá', 'Casa de Justicia Bosa Centro', 'Consultorio Jurídico de la Universidad Libre'],
    judicial: ['Juzgado de Familia de Bogotá (reparto)', 'Oficina de Apoyo Judicial de Bogotá', 'Dirección Seccional de Administración Judicial'],
  };

  const PLAZO_DOCUMENTOS = 10;
  const PLAZO_GENERAL = 15;
  const plazoPara = (doc) => (/copia|acta|constancia|certific|expediente/i.test(doc) ? PLAZO_DOCUMENTOS : PLAZO_GENERAL);

  function redactar({ tipo, entidad, documento, paraQue, nombre, cedula, ciudad = 'Bogotá D.C.', contacto = '', proceso = '' }) {
    const hoy = fechas.hoy();
    const plazo = plazoPara(documento);
    const limite = fechas.sumarHabiles(hoy, plazo);
    const refProceso = proceso ? ` dentro del proceso o trámite con radicado ${proceso}` : '';
    const para = paraQue.trim().replace(/\.$/, '');
    const escrito = `${ciudad}, ${fechas.fechaLarga(hoy)}

Señores
${entidad}
E. S. D.

Asunto: Derecho de petición de información y documentos (artículo 23 de la Constitución Política y Ley 1755 de 2015).

Yo, ${nombre}, identificado(a) con cédula de ciudadanía n.º ${cedula}, en ejercicio del derecho fundamental de petición, respetuosamente solicito:

1. ${documento}${refProceso}.

HECHOS Y JUSTIFICACIÓN
Necesito esta información o documento para lo siguiente: ${para}. No cuento con ella y reposa en esta entidad.

FUNDAMENTO
Artículo 23 de la Constitución Política; artículos 13 a 33 de la Ley 1437 de 2011, sustituidos por la Ley 1755 de 2015. Conforme al artículo 14, las peticiones de documentos e información deben resolverse dentro de los diez (10) días hábiles siguientes a su recepción, y las demás dentro de los quince (15) días hábiles.

NOTIFICACIONES
Recibiré respuesta en: ${contacto || '[escribe tu correo o dirección]'}.

Atentamente,


${nombre}
C.C. ${cedula}
`;
    const facil = `Le pides a ${entidad} que te entregue: ${documento.toLowerCase()}. Lo necesitas para: ${para}. ` +
      `La ley les da ${plazo} días hábiles para responder. Si la presentas hoy, deberían responder a más tardar el ${fechas.fechaLarga(limite)}. ` +
      'Guarda el número de recibido que te den.';
    return { escrito, facil, plazo, fechaLimite: fechas.iso(limite), entidad, documento, tipo };
  }

  function tutela(caso) {
    const hoy = fechas.hoy();
    return `Bogotá D.C., ${fechas.fechaLarga(hoy)}

Señor(a) Juez de la República (reparto)
E. S. D.

Referencia: Acción de tutela por vulneración del derecho fundamental de petición.
Accionante: [tu nombre y cédula]
Accionada: ${caso.entidad}

HECHOS
1. El ${fechas.fechaLarga(fechas.deIso(caso.fecha_radicacion))} presenté un derecho de petición ante ${caso.entidad}: ${caso.tema}.
2. A la fecha no he recibido respuesta de fondo y el plazo legal se encuentra vencido.

PRETENSIÓN
Que se ordene a ${caso.entidad} responder de fondo, de forma clara y completa, mi petición en un término de 48 horas.

FUNDAMENTO
Artículos 23 y 86 de la Constitución Política; Decreto 2591 de 1991; Ley 1755 de 2015.

PRUEBAS
Copia de la petición y del recibido.

JURAMENTO
Manifiesto bajo juramento que no he presentado otra tutela por los mismos hechos.

[Firma]
`;
  }

  /* ---------------- Cartas ---------------- */
  const GLOSARIO = {
    'radic': 'Recibieron tu solicitud y le dieron un número.',
    'traslado por competencia': 'Mandaron tu solicitud a otra oficina, porque le toca a ella responder.',
    'se requiere': 'Te piden algo que falta.',
    'requerimiento': 'Te piden algo que falta.',
    'aportar': 'Te piden entregar un papel o una prueba.',
    'accede parcialmente': 'Aceptaron una parte de lo que pediste.',
    'se niega': 'No aceptaron lo que pediste.',
    'niega': 'No aceptaron lo que pediste.',
    'desistimiento': 'Si no respondes a tiempo, entienden que ya no quieres seguir.',
    'providencia': 'Es una decisión escrita del juez.',
    'auto ': 'Es una decisión del juez sobre un paso del proceso.',
    'sentencia': 'Es la decisión final del juez.',
    'notific': 'Te están avisando oficialmente de algo.',
    'termino': 'Es el plazo que tienes o que tienen para hacer algo.',
    'recurso de reposicion': 'Puedes pedir a la misma entidad que revise su decisión.',
    'recurso de apelacion': 'Puedes pedir que un superior revise la decisión.',
    'prorroga': 'Pidieron más tiempo para responder.',
    'audiencia': 'Es una reunión oficial con el juez o el conciliador.',
    'conciliacion': 'Es una reunión para llegar a un acuerdo con ayuda de una persona neutral.',
    'fallo': 'Es la decisión del juez.',
    'embargo': 'Pueden retener plata o bienes para pagar una deuda.',
  };

  function terminos(norm) {
    const vistos = new Set();
    return Object.entries(GLOSARIO)
      .filter(([clave, sig]) => norm.includes(clave) && !vistos.has(sig) && vistos.add(sig))
      .map(([palabra, significa]) => ({ palabra: palabra.trim(), significa }));
  }

  function explicarCarta(texto) {
    const norm = C.nlu.normalizar(texto);
    for (const carta of C.data.cartas || []) {
      const nucleo = C.nlu.normalizar(carta.original.replace(/[«»]/g, '')).split(' ').slice(0, 4).join(' ');
      if (nucleo && norm.includes(nucleo)) {
        return { coincide: true, sencillo: carta.sencillo.replace(/[«»]/g, ''), accion: carta.boton, terminos: terminos(norm) };
      }
    }
    const t = terminos(norm);
    let sencillo = t.slice(0, 3).map((x) => x.significa).join(' ') ||
      'No encontré palabras difíciles conocidas. Si quieres, una persona del equipo te ayuda a leerla.';
    const plazo = texto.match(/(\d{1,3})\s*d[ií]as/i);
    if (plazo) sencillo += ` La carta menciona un plazo de ${plazo[1]} días: revisa desde cuándo se cuentan.`;
    return { coincide: false, sencillo, accion: t.length ? 'Ver qué hacer' : 'Hablar con alguien', terminos: t };
  }

  C.legal = { DOCUMENTOS, ENTIDADES, plazoPara, redactar, tutela, explicarCarta, GLOSARIO };
})(window.Cercania);
