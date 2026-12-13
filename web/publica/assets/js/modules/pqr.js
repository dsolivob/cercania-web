/* ==========================================================================
   PQR de acceso a documentos e información (derecho de petición).
   Asistente de 5 pasos → escrito completo + versión fácil + plazo.
   cercanIA NO presenta el escrito: la persona lo radica en el canal oficial
   y luego registra su número de recibido.
   ========================================================================== */
(function (C) {
  'use strict';

  const { $, html, icono, transicion, toast, copiar, descargar, fechas } = C;
  const TOTAL = 4;
  let vista;
  let d = {};
  let resultado = null;
  let casoGuardado = null;

  const progreso = (n) => html`<div class="progreso-pasos" aria-label="Paso ${n} de ${TOTAL}">${Array.from({ length: TOTAL }, (_, i) =>
    html`<i class="${i + 1 < n ? 'hecho' : i + 1 === n ? 'actual' : ''}"></i>`)}</div>`;
  const meta = (n, volver = true) => html`<div class="paso-app__meta">${progreso(n)}${volver
    ? html`<button type="button" class="btn btn--texto" data-pqr-atras>${icono('volver')} Atrás</button>` : html`<span class="insignia">Ley 1755 de 2015</span>`}</div>`;

  function pasoTipo() {
    return html`
      <div class="paso-app">
        ${meta(1, false)}
        <h3>¿Quién tiene el documento o la información?</h3>
        <p>Con un derecho de petición puedes pedirlo gratis. La entidad debe responderte en un plazo fijado por la ley.</p>
        ${C.store.estado.pqrPrefill ? html`<p class="cierre">Vienes de tu orientación: «${C.store.estado.pqrPrefill.tema}». Lo usaremos para redactar.</p>` : ''}
        <div class="opciones">
          <button type="button" class="opcion" data-tipo="masc" aria-pressed="${String(d.tipo === 'masc')}">
            <span class="opcion__icono">${icono('personas')}</span>
            <span>Una entidad de conciliación<small>Centro de conciliación, Casa de Justicia, consultorio jurídico, Personería</small></span>
          </button>
          <button type="button" class="opcion" data-tipo="judicial" aria-pressed="${String(d.tipo === 'judicial')}">
            <span class="opcion__icono">${icono('edificio')}</span>
            <span>Un juzgado o la Rama Judicial<small>Juzgado, oficina de apoyo judicial, dirección seccional</small></span>
          </button>
        </div>
      </div>`;
  }

  function pasoEntidad() {
    return html`
      <div class="paso-app">
        ${meta(2)}
        <h3>¿Qué necesitas que te entreguen?</h3>
        <div class="campo">
          <label for="pqr-entidad">Nombre de la entidad</label>
          <input id="pqr-entidad" data-pqr-campo="entidad" value="${d.entidad || ''}" placeholder="Ejemplo: Centro de Conciliación de la Personería de Bogotá" autocomplete="organization">
          <p class="campo__error" data-error="entidad"></p>
          <div class="chips">${C.legal.ENTIDADES[d.tipo].map((e) => html`<button type="button" class="chip" data-entidad="${e}">${e}</button>`)}</div>
        </div>
        <p class="etiqueta" style="margin-top:1.5rem">Documento o información</p>
        <div class="opciones">${C.legal.DOCUMENTOS[d.tipo].map((doc) => html`
          <button type="button" class="opcion" data-documento="${doc}" aria-pressed="${String(d.documento === doc)}">
            <span class="opcion__icono">${icono('documento')}</span><span>${doc}<small>${C.legal.plazoPara(doc)} días hábiles para responder</small></span>
          </button>`)}
        </div>
        <div class="campo" style="margin-top:1rem">
          <label for="pqr-otro">¿Otra cosa? Escríbela</label>
          <input id="pqr-otro" data-pqr-campo="documentoOtro" value="${d.documentoOtro || ''}" placeholder="Ejemplo: Copia de la grabación de la audiencia">
          <p class="campo__error" data-error="documento"></p>
        </div>
        <div class="navegacion-app"><span></span><button type="button" class="btn btn--primario" data-pqr-siguiente="3">Continuar ${icono('flecha')}</button></div>
      </div>`;
  }

  function pasoDatos() {
    const pre = C.store.estado.pqrPrefill;
    return html`
      <div class="paso-app">
        ${meta(3)}
        <h3>Tus datos para el escrito</h3>
        <p>Van en la carta para que la entidad sepa quién pide y a dónde responder.</p>
        <form data-pqr-form novalidate>
          <div class="campo">
            <label for="pqr-para">¿Para qué lo necesitas?</label>
            <textarea id="pqr-para" data-pqr-campo="paraQue" required placeholder="Ejemplo: para cobrar las cuotas de alimentos que me deben">${d.paraQue || pre?.paraQue || ''}</textarea>
            <p class="campo__error" data-error="paraQue"></p>
          </div>
          <div class="campo">
            <label for="pqr-nombre">Nombre completo</label>
            <input id="pqr-nombre" data-pqr-campo="nombre" value="${d.nombre || ''}" autocomplete="name" required>
            <p class="campo__error" data-error="nombre"></p>
          </div>
          <div class="campo">
            <label for="pqr-cedula">Cédula <span class="campo__ayuda">(solo números)</span></label>
            <input id="pqr-cedula" data-pqr-campo="cedula" value="${d.cedula || ''}" inputmode="numeric" required>
            <p class="campo__error" data-error="cedula"></p>
          </div>
          <div class="campo">
            <label for="pqr-contacto">Correo o dirección para la respuesta</label>
            <input id="pqr-contacto" data-pqr-campo="contacto" value="${d.contacto || ''}" autocomplete="email" required>
            <p class="campo__error" data-error="contacto"></p>
          </div>
          <div class="campo">
            <label for="pqr-ciudad">Ciudad</label>
            <input id="pqr-ciudad" data-pqr-campo="ciudad" value="${d.ciudad || 'Bogotá D.C.'}" autocomplete="address-level2">
          </div>
          <div class="campo">
            <label for="pqr-proceso">Número de proceso <span class="campo__ayuda">(opcional, si lo tienes)</span></label>
            <input id="pqr-proceso" data-pqr-campo="proceso" value="${d.proceso || ''}" placeholder="11001-31-10-003-2025-00123-00">
          </div>
          <label class="check">
            <input type="checkbox" data-pqr-campo="permiso" ${d.permiso ? 'checked' : ''}>
            <span>Autorizo usar estos datos <strong>solo para redactar mi escrito</strong>. cercanIA no lo envía por mí.</span>
          </label>
          <p class="campo__error" data-error="permiso"></p>
          <div class="navegacion-app"><span></span><button type="submit" class="btn btn--primario" data-magnetico>${icono('escribir')} Redactar mi petición</button></div>
        </form>
      </div>`;
  }

  function pasoResultado(ver = 'facil') {
    const r = resultado;
    const limite = fechas.deIso(r.fechaLimite);
    return html`
      <div class="paso-app" style="max-width:900px">
        ${meta(4)}
        <div class="resultado__cabecera">
          <h3>Tu derecho de petición está listo</h3>
          <div class="segmentado" role="group" aria-label="Versión del escrito" data-segmentado>
            <span class="segmentado__indicador liquid" aria-hidden="true"></span>
            <button type="button" aria-pressed="${String(ver === 'facil')}" data-pqr-ver="facil">En palabras simples</button>
            <button type="button" aria-pressed="${String(ver === 'escrito')}" data-pqr-ver="escrito">Escrito completo</button>
          </div>
        </div>
        ${ver === 'facil' ? html`
          <div class="memo">
            <p class="memo__principal">${r.facil}</p>
            <div class="memo__bloque memo__bloque--lugar">
              <h4>${icono('reloj')} Plazo para responder</h4>
              <strong>${r.plazo} días hábiles</strong>
              <p>Si la presentas hoy: a más tardar el ${fechas.fechaLarga(limite)}. Es una estimación; cuenta desde el día en que la reciban.</p>
            </div>
          </div>` : html`<div class="escrito" tabindex="0" aria-label="Texto del derecho de petición">${r.escrito}</div>`}
        <div class="barra-acciones">
          <button type="button" class="btn-glass liquid" data-pqr-copiar>${icono('copiar')} Copiar</button>
          <button type="button" class="btn-glass liquid" data-pqr-descargar>${icono('descargar')} Descargar</button>
          <button type="button" class="btn-glass liquid" data-pqr-leer>${icono('altavoz')} Escuchar</button>
          <button type="button" class="btn btn--texto" data-imprimir-pqr>${icono('imprimir')} Imprimir</button>
        </div>
        <div class="tarjeta" style="margin-top:1.5rem">
          <h4 style="font-size:1.25rem;margin-bottom:.5rem">¿Y ahora qué hago?</h4>
          <ol style="margin:0;padding-left:1.2rem;display:grid;gap:.35rem">
            <li>Preséntala por el correo oficial o la ventanilla de <strong>${r.entidad}</strong>.</li>
            <li>Pide y guarda el <strong>número de recibido</strong>. Abrir un enlace no cuenta como entrega.</li>
            <li>Regístralo aquí para que contemos los días por ti.</li>
          </ol>
          ${casoGuardado ? html`
            <form class="barra-acciones" data-pqr-recibido style="align-items:flex-end">
              <div class="campo" style="margin:0;flex:1;min-width:200px">
                <label for="pqr-recibido">Número de recibido que te dio la entidad</label>
                <input id="pqr-recibido" required placeholder="Ejemplo: 482">
              </div>
              <button class="btn btn--primario" type="submit">${icono('check')} Ya la presenté</button>
            </form>
            <p class="cierre">Guardado en Mi Pasaporte · Número <strong>${casoGuardado.radicado}</strong> · Código <strong>${casoGuardado.codigo}</strong></p>`
          : html`<div class="barra-acciones"><button type="button" class="btn btn--primario" data-pqr-guardar>${icono('candado')} Guardar en Mi Pasaporte</button></div>`}
        </div>
        <div class="navegacion-app"><button type="button" class="btn btn--texto" data-pqr-nueva>Hacer otra petición</button></div>
      </div>`;
  }

  /* ---------------- control ---------------- */
  let paso = 1;
  let verResultado = 'facil';
  function ir(n) {
    paso = n;
    const vistas = { 1: pasoTipo, 2: pasoEntidad, 3: pasoDatos, 4: () => pasoResultado(verResultado) };
    transicion(vista, vistas[n]());
    requestAnimationFrame(() => C.$$('[data-segmentado]', vista).forEach(C.motion.moverIndicador));
  }

  function leerCampos() {
    C.$$('[data-pqr-campo]', vista).forEach((el) => { d[el.dataset.pqrCampo] = el.type === 'checkbox' ? el.checked : el.value.trim(); });
  }

  function error(campo, texto) {
    const p = $(`[data-error="${campo}"]`, vista);
    if (p) p.textContent = texto || '';
    const input = $(`[data-pqr-campo="${campo}"]`, vista);
    input?.setAttribute('aria-invalid', texto ? 'true' : 'false');
    return !texto;
  }

  function validarEntidad() {
    leerCampos();
    if (d.documentoOtro) d.documento = d.documentoOtro;
    const ok1 = error('entidad', d.entidad && d.entidad.length >= 4 ? '' : 'Escribe el nombre de la entidad o elige una sugerida.');
    const ok2 = error('documento', d.documento ? '' : 'Elige qué necesitas o escríbelo.');
    return ok1 && ok2;
  }

  function validarDatos() {
    leerCampos();
    const cedula = (d.cedula || '').replace(/\D/g, '');
    const checks = [
      error('paraQue', (d.paraQue || '').length >= 6 ? '' : 'Cuéntanos para qué lo necesitas.'),
      error('nombre', (d.nombre || '').split(/\s+/).length >= 2 ? '' : 'Escribe tu nombre y apellido.'),
      error('cedula', cedula.length >= 5 && cedula.length <= 11 ? '' : 'Escribe tu cédula sin puntos (5 a 11 números).'),
      error('contacto', (d.contacto || '').length >= 5 ? '' : 'Escribe un correo o una dirección.'),
      error('permiso', d.permiso ? '' : 'Necesitamos tu permiso para redactar el escrito.'),
    ];
    const primero = C.$$('[aria-invalid="true"]', vista)[0];
    primero?.focus();
    return checks.every(Boolean);
  }

  function generar() {
    const cedula = Number(d.cedula.replace(/\D/g, '')).toLocaleString('es-CO');
    resultado = C.legal.redactar({ tipo: d.tipo, entidad: d.entidad, documento: d.documento, paraQue: d.paraQue, nombre: d.nombre, cedula, ciudad: d.ciudad, contacto: d.contacto, proceso: d.proceso });
    casoGuardado = null;
    verResultado = 'facil';
    C.store.estado.pqrPrefill = null;
    ir(4);
  }

  function eventos() {
    vista.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.tipo) { d.tipo = b.dataset.tipo; d.documento = ''; return ir(2); }
      if (b.dataset.entidad) { const i = $('[data-pqr-campo="entidad"]', vista); i.value = b.dataset.entidad; error('entidad', ''); return; }
      if (b.dataset.documento) {
        d.documento = b.dataset.documento;
        $('[data-pqr-campo="documentoOtro"]', vista).value = '';
        C.$$('[data-documento]', vista).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        error('documento', '');
        return;
      }
      if (b.dataset.pqrSiguiente === '3') { if (validarEntidad()) ir(3); return; }
      if (b.hasAttribute('data-pqr-atras')) { leerCampos(); return ir(Math.max(1, paso - 1)); }
      if (b.dataset.pqrVer) { verResultado = b.dataset.pqrVer; return ir(4); }
      if (b.hasAttribute('data-pqr-copiar')) return copiar(resultado.escrito);
      if (b.hasAttribute('data-pqr-descargar')) return descargar(`derecho-de-peticion-${fechas.iso(fechas.hoy())}.txt`, resultado.escrito);
      if (b.hasAttribute('data-pqr-leer')) return C.voz.hablar(resultado.facil);
      if (b.hasAttribute('data-imprimir-pqr')) { verResultado = 'escrito'; ir(4); setTimeout(() => window.print(), 600); return; }
      if (b.hasAttribute('data-pqr-guardar')) {
        casoGuardado = C.store.crearCaso({ tema: `Derecho de petición: ${resultado.documento.toLowerCase()}`, entidad: resultado.entidad, tipo: 'pqr_documentos', plazo: resultado.plazo });
        toast(`Guardado en Mi Pasaporte: ${casoGuardado.radicado} · código ${casoGuardado.codigo}`, 6000);
        return ir(4);
      }
      if (b.hasAttribute('data-pqr-nueva')) { d = {}; resultado = null; casoGuardado = null; return ir(1); }
    });

    vista.addEventListener('submit', (e) => {
      e.preventDefault();
      if (e.target.matches('[data-pqr-form]')) { if (validarDatos()) generar(); return; }
      if (e.target.matches('[data-pqr-recibido]')) {
        const num = $('#pqr-recibido', vista).value.trim();
        if (!num) return;
        const hoy = fechas.iso(fechas.hoy());
        const caso = C.store.registrarEvento(casoGuardado.radicado, { fecha: hoy, titulo: 'Presentaste la petición', detalle: `La entidad dio el número de recibido ${num}. Desde hoy contamos el plazo.` }, 'en_espera', { fecha_radicacion: hoy });
        C.pasaporte?.mostrarCaso(caso, { recienCreado: true });
        toast('Listo. Ahora contamos los días por ti en Mi Pasaporte.');
      }
    });

    vista.addEventListener('input', (e) => {
      if (e.target.getAttribute('aria-invalid') === 'true') error(e.target.dataset.pqrCampo, '');
    });
    vista.addEventListener('focusout', (e) => {
      const c = e.target.dataset?.pqrCampo;
      if (c === 'cedula' && e.target.value && !/^\d{5,11}$/.test(e.target.value.replace(/\D/g, ''))) error('cedula', 'Escribe tu cédula sin puntos (5 a 11 números).');
    });
  }

  function iniciar() {
    vista = $('[data-vista-pqr]');
    eventos();
    vista.innerHTML = pasoTipo();
    document.addEventListener('cercania:tab', (e) => { if (e.detail === 'pqr' && C.store.estado.pqrPrefill && paso === 1) ir(1); });
  }

  C.pqr = { iniciar };
})(window.Cercania);
