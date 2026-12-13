/* ==========================================================================
   Movimiento: apariciones, liquid glass interactivo, imanes, parallax,
   contadores, cabecera inteligente y controles segmentados.
   Todo respeta prefers-reduced-motion y la opción "Menos movimiento".
   ========================================================================== */
(function (C) {
  'use strict';

  const { $, $$ } = C;
  const sistemaReducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  C.menosMovimiento = () => sistemaReducido.matches || document.documentElement.classList.contains('menos-movimiento');
  const puntero = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ---------- Refracción SVG solo donde el navegador la soporta (Chromium) ---------- */
  function detectarRefraccion() {
    const marcas = navigator.userAgentData?.brands?.map((b) => b.brand).join(' ') || '';
    const esChromium = /Chromium|Google Chrome|Microsoft Edge|Opera/.test(marcas) || (/Chrome\//.test(navigator.userAgent) && !/Firefox|FxiOS/.test(navigator.userAgent));
    const esSafari = /Safari\//.test(navigator.userAgent) && !/Chrome\//.test(navigator.userAgent);
    if (esChromium && !esSafari) document.documentElement.classList.add('refraccion');
  }

  /* ---------- Apariciones ---------- */
  const observador = 'IntersectionObserver' in window
    ? new IntersectionObserver((entradas) => {
        entradas.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('visible');
            observador.unobserve(e.target);
          }
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 })
    : null;

  function observar(raiz = document) {
    $$('[data-stagger]', raiz).forEach((grupo) => {
      $$('[data-reveal]', grupo).forEach((el, i) => el.style.setProperty('--d', `${i * 0.08}s`));
    });
    $$('[data-reveal]:not(.visible)', raiz).forEach((el) => (observador ? observador.observe(el) : el.classList.add('visible')));
  }

  /* ---------- Título palabra por palabra ---------- */
  function dividirTitulos() {
    $$('[data-split]').forEach((titulo) => {
      let i = 0;
      const recorrer = (nodo) => {
        [...nodo.childNodes].forEach((hijo) => {
          if (hijo.nodeType === 3) {
            const frag = document.createDocumentFragment();
            hijo.textContent.split(/(\s+)/).forEach((trozo) => {
              if (!trozo) return;
              if (/^\s+$/.test(trozo)) { frag.append(trozo); return; }
              const caja = document.createElement('span');
              caja.className = 'palabra';
              caja.innerHTML = `<span style="--i:${i++}"></span>`;
              caja.firstChild.textContent = trozo;
              frag.append(caja);
            });
            hijo.replaceWith(frag);
          } else if (hijo.nodeType === 1 && hijo.tagName !== 'svg') {
            recorrer(hijo);
          }
        });
      };
      titulo.setAttribute('aria-label', titulo.textContent.replace(/\s+/g, ' ').trim());
      recorrer(titulo);
    });
  }

  /* ---------- Brillo que sigue al puntero (liquid glass y tarjetas) ---------- */
  function brilloPuntero() {
    if (!puntero) return;
    document.addEventListener('pointermove', (e) => {
      const el = e.target.closest?.('.liquid, .tarjeta-brillo');
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    }, { passive: true });
  }

  /* ---------- Botones magnéticos ---------- */
  function magneticos(raiz = document) {
    if (!puntero) return;
    $$('[data-magnetico]:not([data-mag-listo])', raiz).forEach((el) => {
      el.dataset.magListo = '1';
      el.addEventListener('pointermove', (e) => {
        if (C.menosMovimiento()) return;
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left - r.width / 2) * 0.18;
        const y = (e.clientY - r.top - r.height / 2) * 0.28;
        el.style.translate = `${x}px ${y}px`;
      });
      el.addEventListener('pointerleave', () => {
        el.style.transition = 'translate 500ms cubic-bezier(.34,1.56,.64,1), transform 320ms cubic-bezier(.34,1.56,.64,1), box-shadow 320ms';
        el.style.translate = '0 0';
        setTimeout(() => (el.style.transition = ''), 500);
      });
    });
  }

  /* ---------- Parallax suave ---------- */
  function parallax() {
    const capas = $$('[data-parallax]');
    if (!capas.length) return;
    let pendiente = false;
    const mover = () => {
      pendiente = false;
      if (C.menosMovimiento()) { capas.forEach((c) => (c.style.translate = '')); return; }
      const y = window.scrollY;
      capas.forEach((c) => {
        if (y > window.innerHeight * 1.4) return;
        c.style.translate = `0 ${(y * parseFloat(c.dataset.parallax)).toFixed(1)}px`;
      });
    };
    window.addEventListener('scroll', () => { if (!pendiente) { pendiente = true; requestAnimationFrame(mover); } }, { passive: true });
  }

  /* ---------- Cabecera: se esconde al bajar, aparece al subir. Sección activa en el menú ---------- */
  function cabecera() {
    const head = $('[data-cabecera]');
    const urgente = $('[data-urgente]');
    const barra = $('.progreso-lectura');
    const soportaScrollTimeline = CSS.supports?.('animation-timeline: scroll()');
    let ultimo = 0;
    let pendiente = false;
    const actualizar = () => {
      pendiente = false;
      const y = window.scrollY;
      head.classList.toggle('oculta', y > 240 && y > ultimo + 4 && !$('[data-nav]').classList.contains('abierta'));
      if (y < ultimo - 4 || y < 240) head.classList.remove('oculta');
      urgente?.classList.toggle('visible', y > window.innerHeight * 0.7);
      if (!soportaScrollTimeline && barra) {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        barra.style.setProperty('--progreso', max > 0 ? (y / max).toFixed(4) : 0);
      }
      ultimo = y;
    };
    window.addEventListener('scroll', () => { if (!pendiente) { pendiente = true; requestAnimationFrame(actualizar); } }, { passive: true });
    actualizar();

    const enlaces = $$('[data-nav] a');
    const secciones = enlaces.map((a) => $(a.getAttribute('href'))).filter(Boolean);
    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver((entradas) => {
        entradas.forEach((e) => {
          if (e.isIntersecting) enlaces.forEach((a) => a.classList.toggle('activo', a.getAttribute('href') === `#${e.target.id}`));
        });
      }, { rootMargin: '-45% 0px -50% 0px' });
      secciones.forEach((s) => obs.observe(s));
    }
  }

  /* ---------- Contadores animados ---------- */
  function contar(el, valor, ms = 1600) {
    if (C.menosMovimiento()) { el.textContent = C.numero(valor); return; }
    const inicio = performance.now();
    const paso = (t) => {
      const p = Math.min(1, (t - inicio) / ms);
      const e = 1 - Math.pow(1 - p, 4);
      el.textContent = C.numero(valor * e);
      if (p < 1) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  }
  function contadores() {
    const els = $$('[data-contador]');
    if (!('IntersectionObserver' in window)) { els.forEach((el) => contar(el, Number(el.dataset.contador))); return; }
    const obs = new IntersectionObserver((entradas) => {
      entradas.forEach((e) => {
        if (e.isIntersecting) { contar(e.target, Number(e.target.dataset.contador)); obs.unobserve(e.target); }
      });
    }, { threshold: 0.4 });
    els.forEach((el) => obs.observe(el));
  }

  /* ---------- Control segmentado con indicador de vidrio ---------- */
  function moverIndicador(grupo) {
    const ind = grupo.querySelector('.segmentado__indicador');
    const activo = grupo.querySelector('[aria-selected="true"], [aria-pressed="true"]');
    if (!ind || !activo) return;
    grupo.style.setProperty('--x', `${activo.offsetLeft - 5}px`);
    grupo.style.setProperty('--w', `${activo.offsetWidth}px`);
    ind.style.left = '5px';
  }
  function segmentados() {
    const todos = $$('[data-segmentado]');
    todos.forEach(moverIndicador);
    window.addEventListener('resize', () => todos.forEach(moverIndicador));
    document.fonts?.ready.then(() => todos.forEach(moverIndicador));
  }

  function refrescar(raiz) {
    observar(raiz);
    magneticos(raiz);
  }

  function iniciar() {
    document.documentElement.classList.add('js');
    detectarRefraccion();
    dividirTitulos();
    observar();
    brilloPuntero();
    magneticos();
    parallax();
    cabecera();
    contadores();
    segmentados();
  }

  C.motion = { iniciar, refrescar, contar, moverIndicador, observar };
})(window.Cercania);
