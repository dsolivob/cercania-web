/* ==========================================================================
   Comprensión del relato por palabras clave (DEMOSTRACIÓN).
   Misma lógica que server/bot/nlu.py. Propone; la persona siempre confirma.
   ========================================================================== */
(function (C) {
  'use strict';

  const INT = C.data.intenciones || { peligro: [], casos: {} };

  function normalizar(texto) {
    return String(texto || '')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase().replace(/ñ/g, 'n')
      .replace(/[^a-z0-9 ]+/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function contiene(textoNorm, clave) {
    const c = normalizar(clave);
    return !!c && new RegExp(`(^| )${escapar(c)}`).test(textoNorm);
  }

  function hayPeligro(texto) {
    const n = normalizar(texto);
    return INT.peligro.some((p) => contiene(n, p));
  }

  function clasificar(texto) {
    const n = normalizar(texto);
    const ranking = Object.entries(INT.casos)
      .map(([caso, claves]) => ({
        caso: Number(caso),
        puntaje: claves.filter((c) => contiene(n, c)).reduce((s, c) => s + normalizar(c).split(' ').length, 0),
      }))
      .filter((r) => r.puntaje > 0)
      .sort((a, b) => b.puntaje - a.puntaje || a.caso - b.caso)
      .slice(0, 3);
    return { peligro: hayPeligro(texto), ranking };
  }

  C.nlu = { normalizar, hayPeligro, clasificar };
})(window.Cercania);
