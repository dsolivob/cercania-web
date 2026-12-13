/* ==========================================================================
   Observatorio: mapa coroplético por departamento (SVG generado desde el
   GeoJSON del equipo), ranking, KPIs y Sandbox "¿Qué pasaría si…?".
   ========================================================================== */
(function (C) {
  'use strict';

  const { $, $$, esc, numero } = C;
  const D = C.data;
  const PALETA = ['#e3ece0', '#c7d8c3', '#a9bda8', '#e9cdb9', '#dfa98d', '#c8795b', '#94452b'];
  const NOMBRES = {
    indice_zona_caliente_promedio: ['Índice zona caliente', (v) => v.toFixed(1)],
    demanda_por_100k: ['Casos por 100 mil hab.', (v) => numero(v)],
    procesos_en_inventario_2025: ['Procesos represados', (v) => numero(v)],
  };
  // Supuestos del Sandbox (ilustrativos; documentados en docs/arquitectura.md)
  const SUPUESTOS = { tasaMasc: 0.35, tasaWhatsapp: 0.25, costoLitigio: 2_900_000 };

  let metrica = 'indice_zona_caliente_promedio';
  let seleccionado = null;
  const porCodigo = new Map((D.departamentos || []).map((d) => [d.codigo, d]));

  function cuantiles(valores, n) {
    const orden = [...valores].sort((a, b) => a - b);
    return Array.from({ length: n - 1 }, (_, i) => orden[Math.floor(((i + 1) / n) * orden.length)]);
  }

  /* Mapa en 3D: cada departamento es un bloque cuya altura sigue al indicador elegido.
     Los lados son CAPAS copias del contorno (<use>), cada una un poco más arriba; la tapa es el
     contorno que se toca. Se dibujan de atrás (norte) hacia adelante (sur) para que tapen bien. */
  const CAPAS = 10;
  const ALTURA = [4, 7, 10, 13, 16, 20, 24]; // unidades del mapa por clase de la paleta

  function dibujarMapa() {
    const cont = $('[data-mapa]');
    const { ancho, alto, rutas } = D.mapa;
    const defs = Object.entries(rutas).map(([cod, d]) => `<path id="dep-${cod}" d="${d}"></path>`).join('');
    const suelo = Object.keys(rutas).map((cod) => `<use href="#dep-${cod}"></use>`).join('');
    const prismas = Object.keys(rutas).map((cod) => {
      const dep = porCodigo.get(cod);
      const nombre = dep ? dep.departamento : cod;
      const lados = Array.from({ length: CAPAS }, (_, i) => `<use href="#dep-${cod}" style="--i:${i}"></use>`).join('');
      return `<g class="prisma" data-prisma="${cod}"><g class="lados" aria-hidden="true">${lados}</g>`
        + `<path class="tapa" d="${rutas[cod]}" data-cod="${cod}" tabindex="0" role="button" aria-label="${esc(nombre)}"></path></g>`;
    }).join('');
    cont.innerHTML = `<div class="mapa__escena"><svg viewBox="-10 -40 ${ancho + 20} ${alto + 60}" role="img" aria-label="Mapa de Colombia por departamento, en relieve">
      <defs>${defs}<filter id="mapa-sombra" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="9"/></filter></defs>
      <g class="suelo" filter="url(#mapa-sombra)">${suelo}</g><g class="prismas">${prismas}</g></svg></div>`;

    // De atrás hacia adelante: el borde inferior de cada departamento decide el orden.
    const g = cont.querySelector('.prismas');
    [...g.children]
      .map((p) => { const b = p.querySelector('.tapa').getBBox(); return [b.y + b.height, p]; })
      .sort((a, b) => a[0] - b[0])
      .forEach(([, p]) => g.append(p));

    // Recuadro para San Andrés y Providencia (desplazado en el mapa)
    const sa = cont.querySelector('.tapa[data-cod="88"]');
    if (sa) {
      const b = sa.getBBox();
      const svg = cont.querySelector('svg');
      const ns = 'http://www.w3.org/2000/svg';
      const r = document.createElementNS(ns, 'rect');
      Object.entries({ x: b.x - 8, y: b.y - 8, width: b.width + 16, height: b.height + 16, rx: 6, class: 'recuadro' }).forEach(([k, v]) => r.setAttribute(k, v));
      const t = document.createElementNS(ns, 'text');
      Object.entries({ x: b.x - 8, y: b.y + b.height + 20, class: 'recuadro-txt' }).forEach(([k, v]) => t.setAttribute(k, v));
      t.textContent = 'San Andrés';
      svg.prepend(r);
      svg.append(t);
    }
  }

  function oscurecer(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map((x) => Math.round(x * (1 - f)));
    return `rgb(${c.join(',')})`;
  }

  /** Inclinación suave del mapa con el puntero (no con «menos movimiento» ni en pantallas táctiles). */
  function inclinar() {
    const caja = $('.obs__mapa');
    const escena = $('.mapa__escena');
    if (!escena || !matchMedia('(hover: hover)').matches) return;
    caja.addEventListener('pointermove', (e) => {
      if (C.menosMovimiento()) return;
      const r = caja.getBoundingClientRect();
      escena.style.setProperty('--ry', `${(((e.clientX - r.left) / r.width) - 0.5) * 8}deg`);
      escena.style.setProperty('--rx', `${(((e.clientY - r.top) / r.height) - 0.5) * -5}deg`);
    });
    caja.addEventListener('pointerleave', () => { escena.style.removeProperty('--ry'); escena.style.removeProperty('--rx'); });
  }

  function colorear() {
    const valores = D.departamentos.map((d) => d[metrica]).filter((v) => v != null);
    const cortes = cuantiles(valores, PALETA.length);
    $$('[data-mapa] .prisma').forEach((p, i) => {
      const dep = porCodigo.get(p.dataset.prisma);
      const v = dep?.[metrica];
      const clase = v == null ? -1 : cortes.filter((c) => v >= c).length;
      const color = clase < 0 ? '#ece6da' : PALETA[clase];
      p.style.setProperty('--h', `${clase < 0 ? 2 : ALTURA[clase]}px`);
      p.style.setProperty('--tapa', color);
      p.style.setProperty('--lado', oscurecer(color, clase < 0 ? 0.12 : 0.28));
      p.style.setProperty('--retraso', C.menosMovimiento() ? '0ms' : `${i * 18}ms`);
    });
    $('[data-leyenda]').innerHTML = `<span>Menos</span><span class="escala">${PALETA.map((c) => `<i style="background:${c}"></i>`).join('')}</span><span>Más · ${esc(NOMBRES[metrica][0])}</span>`;
    ranking();
  }

  function ranking() {
    const top = [...D.departamentos].filter((d) => d[metrica] != null).sort((a, b) => b[metrica] - a[metrica]).slice(0, 8);
    const max = top[0]?.[metrica] || 1;
    const ol = $('[data-ranking]');
    ol.innerHTML = top.map((d) => `
      <li data-cod="${d.codigo}" tabindex="0"><span>${esc(d.departamento)}</span><span>${NOMBRES[metrica][1](d[metrica])}</span>
        <span class="barra"><i data-ancho="${((d[metrica] / max) * 100).toFixed(1)}"></i></span></li>`).join('');
    requestAnimationFrame(() => requestAnimationFrame(() => $$('[data-ancho]', ol).forEach((i) => (i.style.width = `${i.dataset.ancho}%`))));
  }

  function tooltip(path, evento) {
    const tip = $('[data-tooltip-mapa]');
    const dep = porCodigo.get(path.dataset.cod);
    if (!dep) return;
    tip.innerHTML = `<strong>${esc(dep.departamento)}</strong>
      ${esc(NOMBRES[metrica][0])}: <b>${NOMBRES[metrica][1](dep[metrica] ?? 0)}</b><br>
      Juzgados: ${numero(dep.juzgados || 0)} · Consultorios: ${numero(dep.consultorios_juridicos || 0)}<br>
      Casas de justicia: ${numero(dep.casas_justicia || 0)}`;
    tip.hidden = false;
    const caja = $('.obs__mapa').getBoundingClientRect();
    let x, y;
    if (evento && evento.clientX) { x = evento.clientX - caja.left + 16; y = evento.clientY - caja.top + 16; }
    else { const r = path.getBoundingClientRect(); x = r.left - caja.left + r.width / 2; y = r.top - caja.top + r.height / 2; }
    x = Math.min(x, caja.width - tip.offsetWidth - 10);
    y = Math.min(y, caja.height - tip.offsetHeight - 10);
    tip.style.left = `${Math.max(10, x)}px`;
    tip.style.top = `${Math.max(10, y)}px`;
  }

  function seleccionar(cod) {
    seleccionado = porCodigo.get(cod);
    $$('[data-mapa] .prisma').forEach((p) => p.classList.toggle('activo', p.dataset.prisma === cod));
    $('[data-sandbox-titulo]').textContent = seleccionado ? seleccionado.departamento : 'Elige un departamento en el mapa';
    sandbox();
  }

  /* ---------------- Sandbox ---------------- */
  const conCasas = D.departamentos.filter((d) => d.casas_justicia > 0 && d.atenciones_casas_justicia_2025 > 0);
  function sandbox() {
    const casas = Number($('[data-sb-casas]').value);
    const wa = Number($('[data-sb-wa]').value);
    $('[data-sb-casas-out]').textContent = casas;
    $('[data-sb-wa-out]').textContent = numero(wa);
    const dep = seleccionado || porCodigo.get('11');
    // Atenciones promedio por casa de justicia en el departamento (o nacional si no hay datos).
    const nacional = conCasas.length
      ? conCasas.reduce((s, d) => s + d.atenciones_casas_justicia_2025, 0) / conCasas.reduce((s, d) => s + d.casas_justicia, 0)
      : 5000;
    const base = dep?.casas_justicia > 0 && dep?.atenciones_casas_justicia_2025 > 0
      ? dep.atenciones_casas_justicia_2025 / dep.casas_justicia
      : nacional;
    let resueltos = casas * base * SUPUESTOS.tasaMasc + wa * 12 * SUPUESTOS.tasaWhatsapp;
    if (dep?.demanda_justicia_2025) resueltos = Math.min(resueltos, dep.demanda_justicia_2025 * 0.5);
    const ahorro = resueltos * SUPUESTOS.costoLitigio;
    C.motion.contar($('[data-sb-masc]'), resueltos, 700);
    $('[data-sb-ahorro]').textContent = ahorro >= 1e12 ? `$${(ahorro / 1e12).toFixed(2)} billones` : `$${numero(ahorro / 1e9)} mil millones`;
    if (!seleccionado) $('[data-sandbox-titulo]').textContent = `${dep.departamento} (elige otro en el mapa)`;
  }

  function kpis() {
    const suma = (k) => D.departamentos.reduce((s, d) => s + (d[k] || 0), 0);
    const valores = { demanda: suma('demanda_justicia_2025'), inventario: suma('procesos_en_inventario_2025'), consultorios: suma('consultorios_juridicos'), casas: suma('casas_justicia') };
    $$('[data-kpi]').forEach((el) => (el.dataset.contador = valores[el.dataset.kpi]));
  }

  function iniciar() {
    if (!D.mapa || !D.departamentos) return;
    kpis();
    dibujarMapa();
    colorear();
    sandbox();
    inclinar();

    const mapa = $('[data-mapa]');
    const tip = $('[data-tooltip-mapa]');
    mapa.addEventListener('pointermove', (e) => { const p = e.target.closest('path[data-cod]'); if (p) tooltip(p, e); else tip.hidden = true; });
    mapa.addEventListener('pointerleave', () => (tip.hidden = true));
    mapa.addEventListener('focusin', (e) => { const p = e.target.closest('path[data-cod]'); if (p) tooltip(p); });
    mapa.addEventListener('focusout', () => (tip.hidden = true));
    mapa.addEventListener('click', (e) => { const p = e.target.closest('path[data-cod]'); if (p) seleccionar(p.dataset.cod); });
    mapa.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset.cod) { e.preventDefault(); seleccionar(e.target.dataset.cod); } });

    $('[data-ranking]').addEventListener('click', (e) => { const li = e.target.closest('[data-cod]'); if (li) seleccionar(li.dataset.cod); });
    $('[data-ranking]').addEventListener('keydown', (e) => { const li = e.target.closest('[data-cod]'); if (li && e.key === 'Enter') seleccionar(li.dataset.cod); });

    $('[data-obs-metrica]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-metrica]');
      if (!b) return;
      metrica = b.dataset.metrica;
      $$('[data-metrica]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      C.motion.moverIndicador($('[data-obs-metrica]'));
      colorear();
    });
    $('[data-sb-casas]').addEventListener('input', sandbox);
    $('[data-sb-wa]').addEventListener('input', sandbox);
  }

  C.observatorio = { iniciar, SUPUESTOS };
})(window.Cercania);
