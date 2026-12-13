/* ==========================================================================
   cercanIA · utilidades compartidas
   Scripts clásicos (no módulos ES) para que la web funcione abriendo
   index.html directamente desde el disco (file://).
   ========================================================================== */
(function (global) {
  'use strict';

  const C = (global.Cercania = global.Cercania || {});
  const DATA = global.CercaniaData || {};
  C.data = DATA;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /** Escapa texto para insertarlo como HTML. Todo dato de usuario pasa por aquí. */
  function esc(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /** Plantillas seguras: html`<p>${texto}</p>` escapa las interpolaciones salvo que vengan de raw(). */
  function raw(valor) {
    const s = String(valor ?? '');
    return { __raw: s, toString: () => s };
  }
  const seguro = (x) => (x && x.__raw !== undefined ? x.__raw : esc(x));
  function html(partes, ...valores) {
    return raw(partes.reduce((acc, parte, i) => {
      const v = valores[i - 1];
      const txt = Array.isArray(v) ? v.map(seguro).join('') : v === false || v === null || v === undefined ? '' : seguro(v);
      return acc + txt + parte;
    }));
  }

  function icono(nombre, clase = 'icon') {
    return raw(`<svg class="${clase}" aria-hidden="true"><use href="#i-${nombre}"/></svg>`);
  }

  /** Cambia el contenido de un contenedor con View Transitions (o animación de respaldo) y mueve el foco. */
  function transicion(contenedor, contenido, { foco = true } = {}) {
    const aplicar = () => {
      contenedor.innerHTML = contenido;
      if (!document.startViewTransition || C.menosMovimiento?.()) {
        contenedor.classList.remove('entra');
        void contenedor.offsetWidth;
        contenedor.classList.add('entra');
      }
      if (foco) {
        const destino = contenedor.querySelector('h3, h2, [data-foco]');
        if (destino) {
          destino.setAttribute('tabindex', '-1');
          destino.focus({ preventScroll: true });
        }
      }
      C.motion?.refrescar(contenedor);
      contenedor.querySelectorAll('[data-segmentado]').forEach((g) => C.motion?.moverIndicador(g));
    };
    if (document.startViewTransition && !C.menosMovimiento?.()) {
      document.startViewTransition(aplicar);
    } else {
      aplicar();
    }
  }

  let toastTimer;
  function toast(mensaje, ms = 3200) {
    const el = $('[data-toast]');
    if (!el) return;
    el.textContent = mensaje;
    el.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('visible'), ms);
  }

  async function copiar(texto) {
    try {
      await navigator.clipboard.writeText(texto);
      toast('Copiado. Ya puedes pegarlo donde quieras.');
    } catch {
      const area = document.createElement('textarea');
      area.value = texto;
      document.body.append(area);
      area.select();
      document.execCommand('copy');
      area.remove();
      toast('Copiado.');
    }
  }

  /* ---------------- Publicada como artifact de Claude (iframe aislado) ---------------------------------
     Ahí no hay descargas directas, impresión ni micrófono nativo: se usan las capacidades del visor. */
  // Dentro de Streamlit (repositorio del bot del equipo) la página va en un iframe del mismo servidor:
  // ahí sí se puede descargar, imprimir y usar el micrófono, así que no cuenta como «alojada».
  const enStreamlit = new URLSearchParams(location.search).has('streamlitUrl');
  const alojado = !enStreamlit && (() => { try { return window.self !== window.top; } catch { return true; } })();
  if (alojado) document.documentElement.classList.add('alojado');
  const capacidades = {};
  function capacidad(nombre) {
    if (!alojado || !window.claude?.use) return Promise.resolve(null);
    if (!(nombre in capacidades)) capacidades[nombre] = Promise.resolve(window.claude.use(nombre)).catch(() => null);
    return capacidades[nombre];
  }

  async function descargar(nombre, texto) {
    if (alojado) {
      const d = await capacidad('downloads');
      if (d) {
        try { await d.save({ filename: nombre, data: texto }); toast('Descargado: ' + nombre); return; }
        catch (e) { if (e?.code === 'declined') return; }
      }
      return copiar(texto).then(() => toast('Aquí no se puede descargar; copiamos el texto para que lo pegues.', 5000));
    }
    const blob = new Blob([texto], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: nombre });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Descargado: ' + nombre);
  }

  /* ---------------- Fechas y días hábiles (misma lógica que server/services/dias_habiles.py) ------------- */
  const FESTIVOS = new Set(DATA.festivos || []);
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const deIso = (s) => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
  const hoy = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const esHabil = (d) => d.getDay() !== 0 && d.getDay() !== 6 && !FESTIVOS.has(iso(d));

  function sumarHabiles(inicio, dias) {
    const d = new Date(inicio);
    let n = 0;
    while (n < dias) { d.setDate(d.getDate() + 1); if (esHabil(d)) n++; }
    return d;
  }
  function habilesEntre(desde, hasta) {
    if (+desde === +hasta) return 0;
    const signo = hasta > desde ? 1 : -1;
    const [a, b] = signo === 1 ? [desde, hasta] : [hasta, desde];
    const d = new Date(a);
    let n = 0;
    while (d < b) { d.setDate(d.getDate() + 1); if (esHabil(d)) n++; }
    return n * signo;
  }
  const fechaLarga = (d) => `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
  const fechaCorta = (s) => { const d = deIso(s); return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`; };
  const numero = (n) => Math.round(n).toLocaleString('es-CO');

  function resumenPlazo(caso, ref = hoy()) {
    const plazo = caso.plazo_dias_habiles;
    if (!plazo) return { aplica: false };
    const inicio = deIso(caso.fecha_radicacion);
    const limite = sumarHabiles(inicio, plazo);
    const restantes = habilesEntre(ref, limite);
    const transcurridos = Math.max(0, Math.min(plazo, habilesEntre(inicio, ref)));
    return { aplica: true, plazo, fecha_limite: iso(limite), restantes, transcurridos, vencido: restantes < 0 || caso.estado === 'vencido' };
  }

  /** Detecta si la página la sirve el backend de Python (habilita la API real del bot). */
  let servidor = null;
  async function hayServidor() {
    if (servidor !== null) return servidor;
    if (location.protocol === 'file:' || alojado || enStreamlit) return (servidor = false);
    try {
      const r = await fetch('api/salud', { cache: 'no-store' });
      servidor = r.ok ? await r.json() : false;
    } catch { servidor = false; }
    return servidor;
  }

  Object.assign(C, {
    $, $$, esc, raw, html, icono, transicion, toast, copiar, descargar,
    fechas: { iso, deIso, hoy, esHabil, sumarHabiles, habilesEntre, fechaLarga, fechaCorta, resumenPlazo },
    numero, hayServidor, alojado, enStreamlit, capacidad,
  });
})(window);
