/* ==========================================================================
   Asistente: pestañas + recorrido "Contar mi problema".
   Relato (voz, texto o formulario) → confirmación → seguridad → orientación
   con doble salida (memo ciudadano / diagnóstico técnico).
   ========================================================================== */
(function (C) {
  'use strict';

  const { $, $$, html, raw, icono, transicion, toast, esc } = C;
  const D = C.data;

  const GRUPOS = [
    { id: 'familia', titulo: 'Familia y cuota', desc: 'Cuota de alimentos, custodia, visitas', icono: 'personas', grupos: ['Alimentos', 'Familia'] },
    { id: 'arriendo', titulo: 'Arriendo y vivienda', desc: 'Inquilino, dueño, desalojo', icono: 'edificio', grupos: ['Arriendo'] },
    { id: 'deuda', titulo: 'Deudas y préstamos', desc: 'Plata prestada, pagarés, cobros', icono: 'documento', grupos: ['Deuda'] },
    { id: 'vecinos', titulo: 'Vecinos', desc: 'Ruido, mascotas, daños, lotes', icono: 'lugar', grupos: ['Convivencia'] },
    { id: 'trabajo', titulo: 'Trabajo', desc: 'Salario, despido', icono: 'formulario', grupos: ['Trabajo'] },
    { id: 'salud', titulo: 'Salud y EPS', desc: 'Medicamentos, citas', icono: 'escudo', grupos: ['Salud'] },
    { id: 'penal', titulo: 'Un familiar detenido', desc: 'Captura, audiencia', icono: 'candado', grupos: ['Penal'] },
    { id: 'consumo', titulo: 'Una compra', desc: 'Garantía, producto dañado', icono: 'check', grupos: ['Consumo'] },
  ];

  const EJEMPLOS = [
    'El papá de mi hijo no le da la cuota',
    'La EPS no me entrega un medicamento',
    'Mi inquilino no me paga el arriendo',
    'El vecino pone música muy duro',
    'No me pagaron el salario',
  ];

  const VIA = {
    ICBF: 'Conciliación extrajudicial ante Defensoría de Familia (requisito de procedibilidad)',
    CJ: 'Mecanismo alternativo (MASC): conciliación en Casa de Justicia',
    PERSONERIA: 'Conciliación en derecho ante la Personería',
    INSPECCION: 'Acción policiva ante Inspección de Policía',
    COMISARIA: 'Medida de protección (no conciliable por riesgo)',
    CONSULTORIO: 'Asesoría jurídica gratuita / vía judicial',
    DEFENSORIA: 'Defensa técnica pública (Defensoría del Pueblo)',
    MINTRABAJO: 'Inspección del trabajo / conciliación laboral',
    SIC: 'Protección al consumidor (Ley 1480 de 2011)',
    FISCALIA: 'Denuncia penal',
  };

  const estado = { modo: 'escribir', relato: '', ranking: [], caso: null, adjunto: null, dictado: null, vistaResultado: 'memo' };
  let vista;

  /* ======================== Pestañas ======================== */
  function irA(tab, { desplazar = true } = {}) {
    const lista = $('[role="tablist"][data-segmentado]');
    $$('[role="tab"]', lista).forEach((t) => {
      const activa = t.dataset.tab === tab;
      t.setAttribute('aria-selected', String(activa));
      t.tabIndex = activa ? 0 : -1;
    });
    $$('[data-panel]').forEach((p) => (p.hidden = p.dataset.panel !== tab));
    C.motion.moverIndicador(lista);
    document.dispatchEvent(new CustomEvent('cercania:tab', { detail: tab }));
    if (desplazar) $('#asistente').scrollIntoView({ behavior: C.menosMovimiento() ? 'auto' : 'smooth' });
  }

  function prepararPestanas() {
    const lista = $('[role="tablist"][data-segmentado]');
    lista.addEventListener('click', (e) => {
      const t = e.target.closest('[role="tab"]');
      if (t) irA(t.dataset.tab, { desplazar: false });
    });
    lista.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      const tabs = $$('[role="tab"]', lista);
      const i = tabs.indexOf(document.activeElement);
      let j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : tabs.length - 1;
      j = (j + tabs.length) % tabs.length;
      tabs[j].focus();
      irA(tabs[j].dataset.tab, { desplazar: false });
      e.preventDefault();
    });
  }

  /* ======================== Vistas ======================== */
  const progreso = (actual, total = 3) =>
    raw(`<div class="progreso-pasos" aria-label="Paso ${actual} de ${total}">${Array.from({ length: total }, (_, i) =>
      `<i class="${i + 1 < actual ? 'hecho' : i + 1 === actual ? 'actual' : ''}"></i>`).join('')}</div>`);

  function vistaInicio() {
    const modos = [['escribir', 'Escribir', 'escribir'], ['hablar', 'Hablar', 'hablar'], ['formulario', 'Formulario', 'formulario']];
    const chipsModo = modos.map(([id, t, ic]) =>
      html`<button type="button" class="chip" data-modo-relato="${id}" aria-pressed="${String(estado.modo === id)}">${icono(ic)}${t}</button>`);

    let cuerpo;
    if (estado.modo === 'hablar') {
      cuerpo = html`
        <div class="grabadora">
          <button type="button" class="grabadora__boton" data-grabar aria-label="Empezar a hablar">${icono('hablar')}</button>
          <p data-estado-grabacion>${C.voz.disponibleDictado ? 'Toca el micrófono y habla con calma. Te pediremos permiso para usarlo.' : 'Tu navegador no permite dictar. Puedes escribir aquí abajo.'}</p>
          <div class="campo transcripcion">
            <label for="relato-texto">Lo que vamos entendiendo (puedes corregirlo)</label>
            <textarea id="relato-texto" class="area-texto" data-relato placeholder="Aquí aparecerá lo que digas…">${estado.relato}</textarea>
          </div>
        </div>`;
    } else if (estado.modo === 'formulario') {
      cuerpo = html`
        <p class="etiqueta">¿Con qué tiene que ver tu problema?</p>
        <div class="opciones">${GRUPOS.map((g) => html`
          <button type="button" class="opcion" data-grupo="${g.id}">
            <span class="opcion__icono">${icono(g.icono)}</span>
            <span>${g.titulo}<small>${g.desc}</small></span>
          </button>`)}</div>`;
    } else {
      cuerpo = html`
        <div class="campo">
          <label for="relato-texto">Cuéntanos qué pasó</label>
          <textarea id="relato-texto" class="area-texto" data-relato placeholder="Ejemplo: El papá de mi hijo no le da la cuota desde hace meses.">${estado.relato}</textarea>
        </div>
        <div class="ejemplos">
          <p>¿No sabes cómo empezar? Toca un ejemplo:</p>
          <div class="chips">${EJEMPLOS.map((e) => html`<button type="button" class="chip" data-ejemplo="${e}">${e}</button>`)}</div>
        </div>
        <div class="campo" style="margin-top:1.25rem">
          <label for="relato-foto">Foto de un papel <span class="campo__ayuda">(opcional, se queda en tu equipo)</span></label>
          <input id="relato-foto" type="file" accept="image/*,application/pdf" data-adjunto>
          ${estado.adjunto ? html`<p class="campo__ayuda">${icono('check')} ${estado.adjunto}</p>` : ''}
        </div>`;
    }

    const continuar = estado.modo === 'formulario' ? '' : html`
      <div class="navegacion-app">
        <span class="campo__ayuda">${icono('candado')} Solo usamos esto para orientarte.</span>
        <button type="button" class="btn btn--primario" data-continuar data-magnetico>Continuar ${icono('flecha')}</button>
      </div>`;

    return html`
      <div class="paso-app">
        <div class="paso-app__meta">${progreso(1)}<span class="insignia">Paso 1 de 3</span></div>
        <h3>Cuéntanos con tus palabras</h3>
        <p>Como se lo contarías a alguien de confianza. No necesitas saber palabras legales.</p>
        <div class="modos" role="group" aria-label="Cómo prefieres contarlo">${chipsModo}</div>
        ${raw(cuerpo)}
        ${raw(continuar)}
      </div>`;
  }

  function vistaGrupo(grupoId) {
    const g = GRUPOS.find((x) => x.id === grupoId);
    const casos = D.respuestas.filter((r) => g.grupos.includes(r.grupo));
    return html`
      <div class="paso-app">
        <div class="paso-app__meta">${progreso(1)}<button type="button" class="btn btn--texto" data-volver-inicio>${icono('volver')} Volver</button></div>
        <h3>${g.titulo}: ¿cuál se parece más?</h3>
        <p>Elige la opción más cercana. Si ninguna encaja, cuéntalo con tus palabras.</p>
        <div class="opciones">${casos.map((r) => html`
          <button type="button" class="opcion" data-elegir-caso="${r.caso}">
            <span class="opcion__icono">${icono(r.hay_peligro ? 'alerta' : 'flecha')}</span><span>${r.titulo}</span>
          </button>`)}
          <button type="button" class="opcion" data-modo-relato="escribir"><span class="opcion__icono">${icono('escribir')}</span><span>Ninguna: lo escribo yo</span></button>
        </div>
      </div>`;
  }

  function vistaConfirmar() {
    const c = D.respuestas.find((r) => r.caso === estado.caso);
    const otras = estado.ranking.slice(1).map((r) => D.respuestas.find((x) => x.caso === r.caso)).filter(Boolean);
    return html`
      <div class="paso-app">
        <div class="paso-app__meta">${progreso(2)}<span class="insignia">Paso 2 de 3</span></div>
        <h3>Esto fue lo que entendimos</h3>
        <div class="burbuja-entendi">
          <small>${c.grupo}</small>
          <strong>${c.titulo}</strong>
          ${estado.relato ? html`<p class="relato-citado">«${estado.relato}»</p>` : ''}
        </div>
        <p>¿Es así?</p>
        <div class="barra-acciones">
          <button type="button" class="btn btn--primario" data-confirmar="si" data-magnetico>${icono('check')} Sí, es eso</button>
          <button type="button" class="btn btn--contorno" data-confirmar="no">No, es otra cosa</button>
        </div>
        ${otras.length ? html`<div class="ejemplos"><p>¿O tal vez es…?</p><div class="chips">${otras.map((o) =>
          html`<button type="button" class="chip" data-elegir-caso="${o.caso}">${o.titulo}</button>`)}</div></div>` : ''}
      </div>`;
  }

  function vistaUrgencia() {
    return html`
      <div class="paso-app">
        <div class="urgencia">
          <h3 data-foco>${icono('alerta')} Tu seguridad es lo primero</h3>
          <p>Por lo que nos cuentas, podrías estar en peligro. Si es así, llama ahora. Es gratis.</p>
          <div class="lineas">${D.intenciones.lineas_urgencia.map((l) => html`
            <a class="linea" href="tel:${l.numero}"><strong>${l.numero}</strong><span>${l.nombre}</span></a>`)}</div>
          <p style="margin-top:1.25rem">No borres mensajes ni fotos de amenazas. No guardamos esta parte de lo que escribiste.</p>
          <div class="barra-acciones">
            <button type="button" class="btn btn--primario" data-salvo>Ya estoy a salvo, seguir</button>
            <button type="button" class="btn btn--contorno" data-volver-inicio>Volver al inicio</button>
          </div>
        </div>
      </div>`;
  }

  function vistaResultado() {
    const c = D.respuestas.find((r) => r.caso === estado.caso);
    const lugar = D.lugares[c.adonde_ir] || { nombre: c.adonde_ir, texto: '' };
    const memo = estado.vistaResultado === 'memo';

    const seguridad = c.hay_peligro ? html`
      <div class="urgencia" style="margin-bottom:1.25rem">
        <h4>${icono('alerta')} Primero tu seguridad</h4>
        <div class="lineas">${D.intenciones.lineas_urgencia.slice(0, 3).map((l) => html`
          <a class="linea" href="tel:${l.numero}"><strong>${l.numero}</strong><span>${l.nombre}</span></a>`)}</div>
      </div>` : '';

    const cuerpoMemo = html`
      ${raw(seguridad)}
      <div class="memo">
        <div>
          <p class="memo__principal">${c.pantalla.parrafo_principal}</p>
          <details class="entender-mejor solo-detalle"><summary>Entender mejor</summary><p>${c.pantalla.boton_entender_mejor}</p></details>
          <div class="memo__bloque" style="margin-top:1.25rem">
            <h4>${icono('documento')} Lleva estos papeles, en este orden</h4>
            <ol class="documentos" data-documentos>${c.documentos_en_orden.map((d) => html`
              <li tabindex="0" role="checkbox" aria-checked="false"><strong>${d.documento}</strong><small>${d.por_que}</small></li>`)}</ol>
            <p class="campo__ayuda" style="margin-top:.75rem">${c.como_llevarlos}</p>
          </div>
        </div>
        <div style="display:grid;gap:1.25rem;align-content:start">
          <div class="memo__bloque memo__bloque--lugar">
            <h4>${icono('lugar')} Adónde ir</h4>
            <strong>${lugar.nombre}</strong>
            <p>${lugar.texto}</p>
          </div>
          <div class="memo__bloque">
            <h4>${icono('personas')} Si allí no te resuelven</h4>
            <p class="campo__ayuda">${c.si_no_resuelven.texto}</p>
            <ul class="lista-check" style="margin-top:.75rem">${c.si_no_resuelven.lugares.map((k) => html`<li>${D.lugares[k]?.nombre || k}</li>`)}</ul>
          </div>
          <div class="memo__bloque">
            <h4>${icono('chispa')} Si no sabes algo</h4>
            <p class="campo__ayuda">${c.si_no_sabe}</p>
          </div>
        </div>
      </div>
      <p class="cierre">${c.cierre}</p>`;

    const cuerpoTecnico = html`
      <div class="tecnico tarjeta">
        <table>
          <tr><th>Ruta</th><td><code>${c.ruta}</code> · ${c.titulo}</td></tr>
          <tr><th>Área</th><td>${c.grupo}</td></tr>
          <tr><th>Vía sugerida</th><td>${VIA[c.adonde_ir] || 'Orientación humana'}</td></tr>
          <tr><th>Operador competente</th><td>${lugar.nombre}</td></tr>
          <tr><th>Urgencia</th><td>${c.hay_peligro ? 'Alta · riesgo declarado o detectado. Priorizar protección.' : 'Ordinaria'}</td></tr>
          <tr><th>Hechos relatados</th><td>${estado.relato || 'Seleccionado por formulario guiado.'}</td></tr>
          <tr><th>Soportes requeridos</th><td>${c.documentos_en_orden.map((d) => d.documento).join(' · ')}</td></tr>
          <tr><th>Fuente del operador</th><td>${lugar.fuente || '—'}</td></tr>
        </table>
        <p class="campo__ayuda" style="margin-top:1rem">Diagnóstico preliminar para el funcionario. No reemplaza la valoración jurídica de la entidad.</p>
      </div>`;

    return html`
      <div class="paso-app" style="max-width:1000px">
        <div class="paso-app__meta">${progreso(3)}<span class="insignia insignia--ok">${icono('check')} Tu ruta está lista</span></div>
        <div class="resultado__cabecera">
          <h3>${c.titulo}</h3>
          <div class="segmentado" role="group" aria-label="Tipo de documento" data-segmentado data-seg-resultado>
            <span class="segmentado__indicador liquid" aria-hidden="true"></span>
            <button type="button" aria-pressed="${String(memo)}" data-ver="memo">Para ti</button>
            <button type="button" aria-pressed="${String(!memo)}" data-ver="tecnico">Para el funcionario</button>
          </div>
        </div>
        ${memo ? cuerpoMemo : cuerpoTecnico}
        <div class="barra-acciones">
          <button type="button" class="btn-glass liquid" data-leer-resultado>${icono('altavoz')} Escuchar</button>
          <button type="button" class="btn btn--primario" data-pedir-documento data-magnetico>${icono('documento')} Me falta un documento</button>
          <button type="button" class="btn btn--contorno" data-guardar-caso>${icono('candado')} Guardar en Mi Pasaporte</button>
          <button type="button" class="btn btn--texto" data-imprimir>${icono('imprimir')} Imprimir</button>
          <button type="button" class="btn btn--texto" data-volver-inicio>Empezar de nuevo</button>
        </div>
      </div>`;
  }

  /* ======================== Lógica ======================== */
  function mostrar(contenido, opts) {
    transicion(vista, contenido, opts);
    requestAnimationFrame(() => $$('[data-segmentado]', vista).forEach(C.motion.moverIndicador));
  }

  function analizar() {
    const texto = ($('[data-relato]', vista)?.value || '').trim();
    estado.relato = texto;
    if (texto.length < 8) {
      toast('Cuéntanos un poco más, con una o dos frases.');
      $('[data-relato]', vista)?.focus();
      return;
    }
    const r = C.nlu.clasificar(texto);
    if (r.peligro) { mostrar(vistaUrgencia()); return; }
    if (!r.ranking.length) {
      estado.modo = 'formulario';
      toast('Queremos entenderte bien. Elige el tema que más se parezca.');
      mostrar(vistaInicio());
      return;
    }
    estado.ranking = r.ranking;
    estado.caso = r.ranking[0].caso;
    mostrar(vistaConfirmar());
  }

  function alternarDictado(boton) {
    if (estado.dictado) { estado.dictado.detener(); return; }
    const area = $('[data-relato]', vista);
    const aviso = $('[data-estado-grabacion]', vista);
    const base = area.value ? area.value + ' ' : '';
    estado.dictado = C.voz.escuchar({
      alParcial: (t) => { area.value = base + t; },
      alFinal: () => {
        estado.dictado = null;
        boton.classList.remove('grabando');
        boton.setAttribute('aria-label', 'Empezar a hablar');
        aviso.textContent = 'Listo. Revisa el texto y corrígelo si hace falta.';
      },
      alError: (err) => {
        estado.dictado = null;
        boton.classList.remove('grabando');
        aviso.textContent = err === 'not-allowed'
          ? 'No tenemos permiso para usar el micrófono. Puedes escribir aquí abajo.'
          : 'No pudimos escucharte. Puedes intentarlo de nuevo o escribir.';
      },
    });
    if (estado.dictado) {
      boton.classList.add('grabando');
      boton.setAttribute('aria-label', 'Detener grabación');
      aviso.textContent = 'Te escuchamos… toca de nuevo para terminar.';
    }
  }

  function guardarCaso() {
    const c = D.respuestas.find((r) => r.caso === estado.caso);
    const lugar = D.lugares[c.adonde_ir];
    const caso = C.store.crearCaso({ tema: c.titulo, entidad: lugar?.nombre || c.adonde_ir, tipo: 'orientacion', plazo: null, casoRef: c.caso });
    C.pasaporte?.mostrarCaso(caso, { recienCreado: true });
    toast(`Guardado. Tu número es ${caso.radicado} y tu código ${caso.codigo}.`, 6000);
  }

  function eventos() {
    vista.addEventListener('click', (e) => {
      const t = e.target.closest('button, li[role="checkbox"]');
      if (!t) return;
      if (t.dataset.modoRelato) { estado.modo = t.dataset.modoRelato; estado.relato = $('[data-relato]', vista)?.value || estado.relato; mostrar(vistaInicio(), { foco: false }); return; }
      if (t.dataset.ejemplo) { const a = $('[data-relato]', vista); a.value = t.dataset.ejemplo; a.focus(); return; }
      if (t.hasAttribute('data-continuar')) return analizar();
      if (t.hasAttribute('data-grabar')) return alternarDictado(t);
      if (t.dataset.grupo) return mostrar(vistaGrupo(t.dataset.grupo));
      if (t.dataset.elegirCaso) {
        estado.caso = Number(t.dataset.elegirCaso);
        const c = D.respuestas.find((r) => r.caso === estado.caso);
        estado.vistaResultado = 'memo';
        return mostrar(c.hay_peligro ? vistaUrgenciaYLuego() : vistaResultado());
      }
      if (t.dataset.confirmar === 'si') {
        estado.vistaResultado = 'memo';
        const c = D.respuestas.find((r) => r.caso === estado.caso);
        return mostrar(c.hay_peligro ? vistaUrgenciaYLuego() : vistaResultado());
      }
      if (t.dataset.confirmar === 'no') { estado.modo = 'formulario'; return mostrar(vistaInicio()); }
      if (t.hasAttribute('data-salvo')) {
        if (estado.caso && estado.pendienteResultado) { estado.pendienteResultado = false; return mostrar(vistaResultado()); }
        estado.modo = 'formulario';
        estado.relato = '';
        return mostrar(vistaInicio());
      }
      if (t.hasAttribute('data-volver-inicio')) { C.voz.detener(); Object.assign(estado, { modo: 'escribir', relato: '', caso: null, ranking: [], adjunto: null }); return mostrar(vistaInicio()); }
      if (t.dataset.ver) { estado.vistaResultado = t.dataset.ver; return mostrar(vistaResultado(), { foco: false }); }
      if (t.hasAttribute('data-leer-resultado')) return C.voz.hablar($('.paso-app', vista).innerText);
      if (t.hasAttribute('data-pedir-documento')) {
        const c = D.respuestas.find((r) => r.caso === estado.caso);
        C.store.estado.pqrPrefill = { paraQue: `adelantar mi caso sobre ${c.titulo.toLowerCase()}`, tema: c.titulo };
        irA('pqr');
        return;
      }
      if (t.hasAttribute('data-guardar-caso')) return guardarCaso();
      if (t.hasAttribute('data-imprimir')) return window.print();
      if (t.matches('li[role="checkbox"]')) {
        const listo = t.classList.toggle('listo');
        t.setAttribute('aria-checked', String(listo));
      }
    });
    vista.addEventListener('keydown', (e) => {
      if ((e.key === ' ' || e.key === 'Enter') && e.target.matches('li[role="checkbox"]')) { e.preventDefault(); e.target.click(); }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.matches('[data-relato]')) analizar();
    });
    vista.addEventListener('change', (e) => {
      if (e.target.matches('[data-adjunto]')) {
        const f = e.target.files[0];
        estado.adjunto = f ? `${f.name} (${Math.round(f.size / 1024)} KB) · no se envía a ningún servidor` : null;
        if (f) toast('Adjuntaste un archivo. Se queda en tu equipo.');
      }
    });
  }

  /** Con un caso marcado como peligroso, primero se muestra la pantalla de seguridad. */
  function vistaUrgenciaYLuego() {
    estado.pendienteResultado = true;
    return vistaUrgencia();
  }

  function iniciar() {
    vista = $('[data-vista-relato]');
    prepararPestanas();
    eventos();
    vista.innerHTML = vistaInicio();

    // Accesos directos desde el hero ("Necesito ayuda", Hablar, Escribir, Formulario)
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ir]');
      if (!b) return;
      e.preventDefault();
      if (b.dataset.modo) estado.modo = b.dataset.modo;
      irA(b.dataset.ir === 'relato' ? 'relato' : b.dataset.ir);
      mostrar(vistaInicio(), { foco: false });
      setTimeout(() => {
        if (estado.modo === 'hablar') $('[data-grabar]', vista)?.focus({ preventScroll: true });
        else $('[data-relato], [data-grupo]', vista)?.focus({ preventScroll: true });
      }, 650);
    });
  }

  C.asistente = { iniciar, irA, esc };
})(window.Cercania);
