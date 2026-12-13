/* ==========================================================================
   cercanIA · punto de entrada
   ========================================================================== */
(function (C) {
  'use strict';

  function menuMovil() {
    const boton = C.$('[data-accion="menu"]');
    const nav = C.$('[data-nav]');
    const cerrar = () => { nav.classList.remove('abierta'); boton.setAttribute('aria-expanded', 'false'); };
    boton.addEventListener('click', () => {
      const abierta = nav.classList.toggle('abierta');
      boton.setAttribute('aria-expanded', String(abierta));
      if (abierta) nav.querySelector('a')?.focus();
    });
    nav.addEventListener('click', (e) => { if (e.target.closest('a')) cerrar(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('abierta')) { cerrar(); boton.focus(); } });
  }

  function iniciar() {
    if (!C.data || !C.data.respuestas) {
      console.error('Faltan los datos: ejecuta  py scripts/build_data.py');
      return;
    }
    // Los observadores de movimiento deben existir antes de pintar las vistas.
    C.motion.iniciar();
    C.a11y.iniciar();
    menuMovil();
    C.asistente.iniciar();
    C.pqr.iniciar();
    C.carta.iniciar();
    C.pasaporte.iniciar();
    C.whatsapp.iniciar();
    C.observatorio.iniciar();
    C.motion.observar();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})(window.Cercania);
