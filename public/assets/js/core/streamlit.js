/* ==========================================================================
   Puente con Streamlit. Cuando la página corre dentro de la app de Streamlit del
   equipo (repositorio Hackaton-GovTech-2026, web/publica.py), habla con Python por
   mensajes: manda {n, accion, datos} y recibe una vista {rev, respuesta_a, respuesta}.
   Así el simulador usa el bot real del equipo sin otro servidor ni CORS.
   Nunca se escribe en la consola nada que haya escrito la persona.
   ========================================================================== */
(function (C) {
  'use strict';

  const activo = !!C.enStreamlit;
  const pendientes = new Map();
  let n = Date.now();
  let ultimaRev = 0;
  let cola = Promise.resolve();

  function alPadre(tipo, extra = {}) {
    window.parent.postMessage({ isStreamlitMessage: true, type: `streamlit:${tipo}`, ...extra }, '*');
  }

  if (activo) {
    document.documentElement.classList.add('en-streamlit');
    // Streamlit le pone scrolling="no" al iframe; la página se desplaza como en cualquier navegador.
    try { window.frameElement?.setAttribute('scrolling', 'yes'); } catch { /* otro origen: no pasa nada */ }
    window.addEventListener('message', (evento) => {
      if (evento.source !== window.parent) return;
      const d = evento.data;
      if (!d || d.type !== 'streamlit:render') return;
      const vista = d.args && d.args.vista;
      if (!vista || vista.rev <= ultimaRev) return;
      ultimaRev = vista.rev;
      const p = pendientes.get(vista.respuesta_a);
      if (p) { pendientes.delete(vista.respuesta_a); p(vista.respuesta); }
    });
    alPadre('componentReady', { apiVersion: 1 });
    alPadre('setFrameHeight', { height: 720 });
  }

  /** Pide algo a Python. Una petición a la vez: Streamlit guarda un solo valor por pieza. */
  function pedir(accion, datos = {}, limite = 90000) {
    if (!activo) return Promise.reject(new Error('sin Streamlit'));
    const turno = cola.then(() => new Promise((resolver, rechazar) => {
      n += 1;
      const mio = n;
      pendientes.set(mio, resolver);
      alPadre('setComponentValue', { value: { n: mio, accion, datos }, dataType: 'json' });
      setTimeout(() => { if (pendientes.delete(mio)) rechazar(new Error('sin respuesta')); }, limite);
    }));
    cola = turno.catch(() => {});
    return turno;
  }

  C.streamlit = { activo, pedir };
})(window.Cercania);
