/* ==========================================================================
   Entender una carta: explica oficios y respuestas en lenguaje claro.
   El texto pegado se trata como DATOS, nunca como instrucciones.
   ========================================================================== */
(function (C) {
  'use strict';

  const { $, html, raw, icono, transicion, esc, toast } = C;
  let vista;
  let ultimo = '';

  function inicio() {
    const ejemplos = (C.data.cartas || []).map((c) => c.original.replace(/[«»]/g, ''));
    return html`
      <div class="paso-app">
        <div class="paso-app__meta"><span class="insignia">${icono('carta')} Lectura fácil</span></div>
        <h3>¿Te llegó una carta y no la entiendes?</h3>
        <p>Pega aquí el texto o escribe la frase que no entiendes. Te decimos qué significa y qué puedes hacer.</p>
        <div class="campo">
          <label for="carta-texto">Texto de la carta</label>
          <textarea id="carta-texto" class="area-texto" data-carta-texto placeholder="Ejemplo: Se dio traslado por competencia a la Secretaría de Salud…">${ultimo}</textarea>
        </div>
        <div class="ejemplos"><p>Prueba con una frase común:</p>
          <div class="chips">${ejemplos.map((e) => html`<button type="button" class="chip" data-carta-ejemplo="${e}">${e}</button>`)}</div>
        </div>
        <div class="navegacion-app"><span class="campo__ayuda">${icono('candado')} El texto no sale de tu equipo.</span>
          <button type="button" class="btn btn--primario" data-carta-explicar data-magnetico>${icono('chispa')} Explicármela</button></div>
      </div>`;
  }

  function marcar(texto, terminos) {
    let seguro = esc(texto);
    terminos.forEach((t) => {
      const patron = t.palabra.normalize('NFD').replace(/[̀-ͯ]/g, '').split('').map((ch) => {
        const variantes = { a: '[aá]', e: '[eé]', i: '[ií]', o: '[oó]', u: '[uú]', n: '[nñ]' };
        return variantes[ch] || ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      }).join('');
      seguro = seguro.replace(new RegExp(`(${patron}\\p{L}*)`, 'giu'), `<mark title="${esc(t.significa)}">$1</mark>`);
    });
    return raw(seguro);
  }

  function resultado(texto) {
    const r = C.legal.explicarCarta(texto);
    const carta = (C.data.cartas || []).find((c) => r.accion === c.boton);
    return html`
      <div class="paso-app">
        <div class="paso-app__meta"><button type="button" class="btn btn--texto" data-carta-volver>${icono('volver')} Leer otra</button>
          <span class="insignia ${r.coincide ? 'insignia--ok' : 'insignia--espera'}">${r.coincide ? 'Frase reconocida' : 'Explicación general'}</span></div>
        <h3>En palabras simples</h3>
        <div class="explicacion">
          <p class="explicacion__sencillo">${r.sencillo}</p>
          ${r.terminos.length ? html`
            <div class="tarjeta"><h4 style="margin-bottom:.75rem">Lo que dice la carta</h4><p class="texto-marcado">${marcar(texto, r.terminos)}</p></div>
            <dl class="glosario">${r.terminos.map((t) => html`<div><dt>${t.palabra}</dt><dd>${t.significa}</dd></div>`)}</dl>` : ''}
          <p class="cierre">No inventamos fechas ni números. Si la carta es de otro caso, está borrosa o dice cosas que no cuadran, pide ayuda a una persona.</p>
        </div>
        <div class="barra-acciones">
          <button type="button" class="btn-glass liquid" data-carta-leer>${icono('altavoz')} Escuchar</button>
          ${carta?.destino === '27' || carta?.destino === '36' || /recib|complet/i.test(r.accion)
            ? html`<a class="btn btn--primario" href="#pasaporte">${icono('reloj')} ${r.accion}</a>`
            : html`<button type="button" class="btn btn--primario" data-carta-ayuda>${icono('personas')} ${r.accion}</button>`}
          <button type="button" class="btn btn--contorno" data-carta-pqr>${icono('documento')} Pedir más información</button>
        </div>
      </div>`;
  }

  function iniciar() {
    vista = $('[data-vista-carta]');
    vista.innerHTML = inicio();
    vista.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.cartaEjemplo) { $('[data-carta-texto]', vista).value = b.dataset.cartaEjemplo; return; }
      if (b.hasAttribute('data-carta-explicar')) {
        const t = $('[data-carta-texto]', vista).value.trim();
        if (t.length < 8) { toast('Pega el texto de la carta, por favor.'); return; }
        ultimo = t;
        transicion(vista, resultado(t));
        return;
      }
      if (b.hasAttribute('data-carta-volver')) return transicion(vista, inicio());
      if (b.hasAttribute('data-carta-leer')) return C.voz.hablar($('.explicacion__sencillo', vista).textContent);
      if (b.hasAttribute('data-carta-ayuda')) { toast('Te conectamos con el equipo por WhatsApp: escribe 6 en el chat.'); $('#whatsapp').scrollIntoView({ behavior: 'smooth' }); return; }
      if (b.hasAttribute('data-carta-pqr')) {
        C.store.estado.pqrPrefill = { paraQue: 'entender y responder la comunicación que me enviaron', tema: 'Una carta que recibí' };
        C.asistente.irA('pqr');
      }
    });
  }

  C.carta = { iniciar };
})(window.Cercania);
