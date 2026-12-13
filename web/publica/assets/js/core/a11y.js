/* ==========================================================================
   "A tu manera": preferencias de accesibilidad, diálogos y botón Escuchar.
   Las preferencias se recuerdan en este equipo (no contienen datos de casos).
   ========================================================================== */
(function (C) {
  'use strict';

  const { $, $$ } = C;
  const CLAVE = 'cercania.preferencias';
  const raiz = document.documentElement;

  function leer() {
    try { return JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch { return {}; }
  }
  function guardar(prefs) {
    try { localStorage.setItem(CLAVE, JSON.stringify(prefs)); } catch { /* modo privado: no pasa nada */ }
  }

  function aplicar(prefs) {
    ['texto-grande', 'alto-contraste', 'lectura-facil', 'menos-movimiento'].forEach((k) => raiz.classList.toggle(k, !!prefs[k]));
    C.voz.velocidad = prefs.velocidad || 1;
    C.voz.voz = prefs.voz || '';
    requestAnimationFrame(() => $$('[data-segmentado]').forEach(C.motion.moverIndicador));
  }

  /* ---------- Diálogos ---------- */
  let ultimoFoco = null;
  function abrir(id) {
    const dlg = document.getElementById(id);
    if (!dlg) return;
    ultimoFoco = document.activeElement;
    dlg.showModal();
  }
  function prepararDialogos() {
    $$('dialog').forEach((dlg) => {
      dlg.addEventListener('click', (e) => {
        if (e.target.closest('[data-cerrar]') || e.target === dlg) dlg.close();
      });
      dlg.addEventListener('close', () => ultimoFoco?.focus?.());
    });
  }

  /* ---------- Botón Escuchar: lee el contenido principal visible ---------- */
  function textoParaLeer() {
    const vista = [...document.querySelectorAll('.app__panel:not([hidden]) .app__vista, [data-vista-pasaporte]')]
      .find((el) => { const r = el.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; });
    if (vista) return vista.innerText;
    return 'Hola. Qué bueno que llegaste. Vamos con calma, paso a paso. Si necesitas contarnos algo, toca el botón Necesito ayuda. ' +
      'Si ya tienes un caso, toca Ver mi caso. Si estás en peligro, llama al 123.';
  }

  function prepararEscuchar() {
    const boton = $('[data-accion="escuchar"]');
    const etiqueta = boton.querySelector('.txt-escuchar');
    boton.addEventListener('click', () => {
      if (boton.getAttribute('aria-pressed') === 'true') { C.voz.detener(); return; }
      C.voz.hablar(textoParaLeer());
    });
    document.addEventListener('cercania:voz', (e) => {
      boton.setAttribute('aria-pressed', String(e.detail.hablando));
      etiqueta.textContent = e.detail.hablando ? 'Detener' : 'Escuchar';
      boton.querySelector('use').setAttribute('href', e.detail.hablando ? '#i-pausa' : '#i-altavoz');
    });
  }

  function iniciar() {
    const prefs = leer();
    aplicar(prefs);
    prepararDialogos();
    prepararEscuchar();

    $$('[data-pref]').forEach((input) => {
      input.checked = !!prefs[input.dataset.pref];
      input.addEventListener('change', () => {
        prefs[input.dataset.pref] = input.checked;
        aplicar(prefs);
        guardar(prefs);
      });
    });

    const vel = $('[data-pref-velocidad]');
    const velOut = $('[data-vel-out]');
    vel.value = prefs.velocidad || 1;
    velOut.textContent = vel.value;
    vel.addEventListener('input', () => {
      prefs.velocidad = Number(vel.value);
      velOut.textContent = vel.value;
      aplicar(prefs);
      guardar(prefs);
    });

    const voz = $('[data-pref-voz]');
    C.voz.llenarSelector(voz);
    voz.value = prefs.voz || '';
    voz.addEventListener('change', () => { prefs.voz = voz.value; aplicar(prefs); guardar(prefs); });
    $('[data-probar-voz]').addEventListener('click', () => C.voz.hablar('Hola. Tómate tu tiempo. Cuéntame con tus palabras qué pasó y miramos por dónde empezar.'));

    document.addEventListener('click', (e) => {
      const accion = e.target.closest('[data-accion]')?.dataset.accion;
      if (accion === 'accesibilidad') abrir('dlg-accesibilidad');
      if (accion === 'privacidad') abrir('dlg-privacidad');
      // En la app de Streamlit del equipo existe el panel real: se abre en otra pestaña.
      if (accion === 'portal') {
        if (C.enStreamlit) window.open('/panel_entidades', '_blank', 'noopener');
        else abrir('dlg-portal');
      }
    });
  }

  C.a11y = { iniciar, abrir };
})(window.Cercania);
