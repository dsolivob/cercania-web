/* ==========================================================================
   Mi Pasaporte: consulta segura del caso (número + código), estado,
   conteo de días hábiles, línea de tiempo y escalamiento (tutela).
   ========================================================================== */
(function (C) {
  'use strict';

  const { $, $$, html, icono, transicion, toast, copiar, descargar, fechas } = C;
  const ESTADOS = {
    en_espera: ['Esperando respuesta', 'insignia--espera'],
    cita_programada: ['Cita programada', 'insignia--ok'],
    vencido: ['Plazo vencido', 'insignia--alerta'],
    respondido: ['La entidad respondió', 'insignia--ok'],
    resuelto: ['Resuelto', 'insignia--ok'],
    por_presentar: ['Listo para presentar', 'insignia--espera'],
  };
  let vista;
  let actual = null;

  function anillo(plazo) {
    if (!plazo.aplica) {
      return html`<div class="anillo"><svg viewBox="0 0 160 160"><circle class="anillo__fondo" cx="80" cy="80" r="70"/><circle class="anillo__valor" cx="80" cy="80" r="70" data-anillo="1"/></svg>
        <div class="anillo__centro"><strong>${icono('check')}</strong><span>Sin plazo legal que contar</span></div></div>`;
    }
    const restantes = Math.max(0, plazo.restantes);
    const fraccion = plazo.vencido ? 1 : Math.min(1, plazo.transcurridos / plazo.plazo);
    return html`<div class="anillo ${plazo.vencido ? 'anillo--alerta' : ''}">
      <svg viewBox="0 0 160 160" aria-hidden="true"><circle class="anillo__fondo" cx="80" cy="80" r="70"/><circle class="anillo__valor" cx="80" cy="80" r="70" data-anillo="${fraccion}"/></svg>
      <div class="anillo__centro">${plazo.vencido
        ? html`<strong>${icono('alerta')}</strong><span>Plazo vencido</span>`
        : html`<strong>${restantes}</strong><span>días hábiles le quedan a la entidad</span>`}</div></div>`;
  }

  function vistaCaso(caso, { recienCreado = false } = {}) {
    const plazo = fechas.resumenPlazo(caso);
    const [txtEstado, claseEstado] = ESTADOS[caso.estado] || [caso.estado, ''];
    return html`
      <div class="caso tarjeta">
        ${recienCreado ? html`<p class="cierre" style="margin:0">${icono('check')} Guardado en esta sesión. Anota tu número <strong>${caso.radicado}</strong> y tu código <strong>${caso.codigo}</strong>.</p>` : ''}
        <div class="caso__cabecera">
          <div><span class="caso__radicado">${caso.radicado}</span><h3>${caso.tema}</h3></div>
          <span class="insignia ${claseEstado}">${txtEstado}</span>
        </div>
        <div class="caso__resumen">
          ${anillo(plazo)}
          <div class="caso__datos">
            <div>${icono('edificio')}<span><strong>Entidad:</strong> ${caso.entidad}</span></div>
            <div>${icono('reloj')}<span><strong>Desde:</strong> ${fechas.fechaLarga(fechas.deIso(caso.fecha_radicacion))}</span></div>
            ${plazo.aplica ? html`<div>${icono('chispa')}<span><strong>Fecha límite estimada:</strong> ${fechas.fechaLarga(fechas.deIso(plazo.fecha_limite))}</span></div>` : ''}
            <div>${icono('candado')}<span>Solo tú puedes ver este caso.</span></div>
          </div>
        </div>
        ${plazo.aplica && plazo.vencido && caso.estado !== 'resuelto' ? html`
          <div class="caso__alerta">
            <strong>Todavía no sabemos si llegó una respuesta</strong>
            <p>El plazo de la entidad ya pasó. Si no te respondieron, puedes pedirle a un juez que les ordene responder con una <strong>acción de tutela</strong>. No necesitas abogado.</p>
            <div class="barra-acciones">
              <button type="button" class="btn btn--peligro" data-pp-tutela>${icono('documento')} Preparar tutela</button>
              <button type="button" class="btn btn--contorno" data-pp-respuesta>Sí me respondieron</button>
            </div>
          </div>` : ''}
        ${caso.estado === 'por_presentar' ? html`<p class="cierre">Aún falta presentarla. Cuando la radiques, registra el número de recibido desde «Pedir un documento».</p>` : ''}
        <div>
          <h4 style="font-size:1.2rem;margin-bottom:1rem">Lo que ha pasado</h4>
          <ol class="linea-tiempo">${caso.eventos.map((e) => html`
            <li data-reveal><time datetime="${e.fecha}">${fechas.fechaCorta(e.fecha)}</time><strong>${e.titulo}</strong><p>${e.detalle}</p></li>`)}</ol>
        </div>
        <div class="barra-acciones">
          ${caso.estado === 'resuelto'
            ? html`<button type="button" class="btn btn--contorno" data-pp-reabrir>Volvió a pasar: reabrir</button>`
            : html`<button type="button" class="btn btn--contorno" data-pp-respuesta>${icono('carta')} Llegó una respuesta</button>`}
          ${caso.estado === 'respondido' ? html`<button type="button" class="btn btn--primario" data-pp-cumplido>${icono('check')} Ya hicieron lo que dijeron</button>` : ''}
          <button type="button" class="btn-glass liquid" data-pp-leer>${icono('altavoz')} Escuchar</button>
          <button type="button" class="btn btn--texto" data-pp-salir>${icono('candado')} Salir de forma segura</button>
        </div>
        <div data-pp-tutela-vista></div>
      </div>`;
  }

  function animarAnillo() {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      $$('[data-anillo]', vista).forEach((c) => { c.style.strokeDashoffset = String(440 - 440 * Number(c.dataset.anillo)); });
    }));
  }

  function mostrarCaso(caso, opts = {}) {
    actual = caso;
    transicion(vista, vistaCaso(caso, opts));
    animarAnillo();
    llenarDemo();
    if (opts.recienCreado) $('#pasaporte').scrollIntoView({ behavior: C.menosMovimiento() ? 'auto' : 'smooth' });
  }

  function vacio() {
    actual = null;
    vista.innerHTML = html`
      <div class="pasaporte__vacio tarjeta">
        <div class="pasaporte__ilustracion" aria-hidden="true"><span></span><span></span><span></span></div>
        <h3>Aquí verás tu caso</h3>
        <p>Escribe tu número y tu código. Por seguridad, solo tú puedes verlo.</p>
      </div>`;
  }

  function llenarDemo() {
    const lista = $('[data-lista-demo]');
    lista.innerHTML = C.store.demo().map((c) => html`
      <li><button type="button" data-demo-radicado="${c.radicado}" data-demo-codigo="${c.codigo}">
        <span><strong>${c.radicado}</strong> · ${c.tema}</span><span>código ${c.codigo}${c.sesion ? ' · tuyo' : ''}</span>
      </button></li>`).join('');
  }

  async function consultar(radicado, codigo) {
    let caso = C.store.consultar(radicado, codigo);
    if (!caso && (await C.hayServidor())) {
      try {
        const r = await fetch('api/casos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ radicado, codigo }) });
        if (r.ok) caso = (await r.json()).caso;
      } catch { /* sin conexión: seguimos con datos locales */ }
    }
    return caso;
  }

  function iniciar() {
    vista = $('[data-vista-pasaporte]');
    const form = $('[data-form-pasaporte]');
    const rad = $('#pp-radicado');
    const cod = $('#pp-codigo');
    llenarDemo();

    const err = (input, msg) => {
      $(`[data-error-for="${input.id}"]`).textContent = msg || '';
      input.setAttribute('aria-invalid', msg ? 'true' : 'false');
      return !msg;
    };
    rad.addEventListener('blur', () => { if (rad.value) err(rad, /^CER-\d{4}-\d{4}$/i.test(rad.value.trim()) ? '' : 'El número tiene esta forma: CER-2026-0000.'); });
    rad.addEventListener('input', () => { rad.value = rad.value.toUpperCase(); if (rad.getAttribute('aria-invalid') === 'true') err(rad, ''); });
    cod.addEventListener('input', () => { cod.value = cod.value.replace(/\D/g, ''); if (cod.getAttribute('aria-invalid') === 'true') err(cod, ''); });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const ok = err(rad, /^CER-\d{4}-\d{4}$/i.test(rad.value.trim()) ? '' : 'El número tiene esta forma: CER-2026-0000.') &
        err(cod, /^\d{4}$/.test(cod.value) ? '' : 'El código tiene 4 números.');
      if (!ok) { form.querySelector('[aria-invalid="true"]').focus(); return; }
      const boton = form.querySelector('[type="submit"]');
      boton.setAttribute('aria-disabled', 'true');
      const caso = await consultar(rad.value.trim(), cod.value);
      boton.removeAttribute('aria-disabled');
      if (!caso) { err(cod, 'El número o el código no coinciden. Revísalos e inténtalo de nuevo.'); cod.focus(); return; }
      mostrarCaso(caso);
    });

    form.addEventListener('click', (e) => {
      const b = e.target.closest('[data-demo-radicado]');
      if (!b) return;
      rad.value = b.dataset.demoRadicado;
      cod.value = b.dataset.demoCodigo;
      form.requestSubmit();
    });

    vista.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || !actual) return;
      if (b.hasAttribute('data-pp-tutela')) {
        const texto = C.legal.tutela(actual);
        const destino = $('[data-pp-tutela-vista]', vista);
        destino.innerHTML = html`
          <h4 style="font-size:1.2rem;margin:.5rem 0 1rem">Borrador de acción de tutela</h4>
          <div class="escrito" tabindex="0">${texto}</div>
          <div class="barra-acciones">
            <button type="button" class="btn-glass liquid" data-pp-copiar>${icono('copiar')} Copiar</button>
            <button type="button" class="btn-glass liquid" data-pp-descargar>${icono('descargar')} Descargar</button>
          </div>
          <p class="cierre">Revísalo con calma. Puedes presentarla en la oficina judicial de reparto o en línea. Un consultorio jurídico te ayuda gratis a revisarla.</p>`;
        destino.classList.add('entra');
        destino.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      if (b.hasAttribute('data-pp-copiar')) return copiar(C.legal.tutela(actual));
      if (b.hasAttribute('data-pp-descargar')) return descargar(`tutela-${actual.radicado}.txt`, C.legal.tutela(actual));
      if (b.hasAttribute('data-pp-respuesta')) {
        C.asistente.irA('carta');
        toast('Pega el texto de la respuesta y te la explicamos.');
        return;
      }
      if (b.hasAttribute('data-pp-cumplido')) {
        const c = C.store.registrarEvento(actual.radicado, { fecha: fechas.iso(fechas.hoy()), titulo: 'Confirmaste el cumplimiento', detalle: 'Caso cerrado. Puedes reabrirlo si algo vuelve a fallar.' }, 'resuelto');
        if (c) mostrarCaso(c);
        return;
      }
      if (b.hasAttribute('data-pp-reabrir')) {
        const c = C.store.registrarEvento(actual.radicado, { fecha: fechas.iso(fechas.hoy()), titulo: 'Reabriste el caso', detalle: 'Volvió a pasar. Revisemos el siguiente paso.' }, 'en_espera');
        if (c) mostrarCaso(c); else toast('Este caso vive en el servidor: reábrelo desde WhatsApp.');
        return;
      }
      if (b.hasAttribute('data-pp-leer')) return C.voz.hablar(vista.innerText);
      if (b.hasAttribute('data-pp-salir')) {
        C.voz.detener();
        form.reset();
        vacio();
        toast('Cerraste tu caso en esta pantalla.');
      }
    });
  }

  C.pasaporte = { iniciar, mostrarCaso };
})(window.Cercania);
