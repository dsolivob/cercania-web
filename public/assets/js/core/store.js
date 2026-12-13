/* ==========================================================================
   Estado de la sesión. Vive solo en memoria: al cerrar la pestaña se olvida.
   (Según la documentación del equipo, no se guardan datos de casos en
   localStorage, URL ni consola.)
   ========================================================================== */
(function (C) {
  'use strict';

  const casos = new Map((C.data.casosDemo || []).map((c) => [c.radicado, structuredClone(c)]));
  const oyentes = new Set();

  function crearCaso({ tema, entidad, tipo, plazo, casoRef = null }) {
    let radicado;
    do { radicado = `CER-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`; } while (casos.has(radicado));
    const fecha = C.fechas.iso(C.fechas.hoy());
    const caso = {
      radicado,
      codigo: String(Math.floor(Math.random() * 10000)).padStart(4, '0'),
      titular: 'Tú (esta sesión)',
      tema, entidad, tipo,
      caso_ref: casoRef,
      estado: 'por_presentar',
      fecha_radicacion: fecha,
      plazo_dias_habiles: plazo,
      eventos: [{ fecha, titulo: 'Preparaste tu solicitud', detalle: 'Falta presentarla en el canal oficial de la entidad y guardar el número de recibido.' }],
      creadoEnSesion: true,
    };
    casos.set(radicado, caso);
    oyentes.forEach((fn) => fn(caso));
    return structuredClone(caso);
  }

  /** Consulta con verificación de titularidad (número + código). */
  function consultar(radicado, codigo) {
    const caso = casos.get(String(radicado).trim().toUpperCase());
    if (!caso || caso.codigo !== String(codigo).trim()) return null;
    return structuredClone(caso);
  }

  function registrarEvento(radicado, evento, estado, cambios = {}) {
    const caso = casos.get(radicado);
    if (!caso) return null;
    caso.eventos.push(evento);
    if (estado) caso.estado = estado;
    Object.assign(caso, cambios);
    return structuredClone(caso);
  }

  const demo = () => [...casos.values()].map((c) => ({ radicado: c.radicado, codigo: c.codigo, tema: c.tema, sesion: !!c.creadoEnSesion }));

  C.store = {
    crearCaso, consultar, registrarEvento, demo,
    alCambiar: (fn) => oyentes.add(fn),
    estado: { casoActual: null, pqrPrefill: null },
  };
})(window.Cercania);
