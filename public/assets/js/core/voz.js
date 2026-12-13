/* ==========================================================================
   Voz: lectura en voz alta (SpeechSynthesis) y dictado (SpeechRecognition).
   Usa las voces del dispositivo; no descarga ni envía audio a terceros desde esta página.
   ========================================================================== */
(function (C) {
  'use strict';

  const synth = window.speechSynthesis;
  const Reconocimiento = window.SpeechRecognition || window.webkitSpeechRecognition;
  let velocidad = 1;
  let vozElegida = '';
  let turno = 0;

  const lang = (v) => v.lang.toLowerCase().replace('_', '-');
  const puntaje = (v) => (lang(v) === 'es-co' ? 100 : 0) + (v.localService ? 15 : 0) + (/^es-(mx|us|419)/.test(lang(v)) ? 8 : 0);
  const voces = () => (synth?.getVoices() || []).filter((v) => /^es(-|$)/.test(lang(v))).sort((a, b) => puntaje(b) - puntaje(a));

  /** Pronuncia siglas y números de emergencia de forma clara. */
  function preparar(texto) {
    return String(texto)
      .replace(/\*|_|`/g, '')
      .replace(/\b123\b/g, 'uno, dos, tres')
      .replace(/\b155\b/g, 'uno, cinco, cinco')
      .replace(/\b141\b/g, 'uno, cuatro, uno')
      .replace(/\bICBF\b/g, 'I, Ce, Be, Efe')
      .replace(/\bEPS\b/g, 'E, Pe, Ese')
      .replace(/\bPQR\b/g, 'Pe, Cu, Erre')
      .replace(/\bSIC\b/g, 'Superintendencia de Industria y Comercio');
  }

  function detener() {
    turno++;
    synth?.cancel();
    document.dispatchEvent(new CustomEvent('cercania:voz', { detail: { hablando: false } }));
  }

  function hablar(texto, { alTerminar } = {}) {
    detener();
    if (!synth || !window.SpeechSynthesisUtterance) {
      C.toast('Tu navegador no puede leer en voz alta. Prueba con Chrome o Edge.');
      return false;
    }
    const mio = turno;
    const partes = preparar(texto).split(/(?<=[.?!:])\s+|\n+/).map((t) => t.trim()).filter(Boolean);
    const lista = voces();
    const voz = lista.find((v) => v.voiceURI === vozElegida) || lista[0];
    document.dispatchEvent(new CustomEvent('cercania:voz', { detail: { hablando: true } }));
    const siguiente = () => {
      if (mio !== turno) return;
      if (!partes.length) {
        document.dispatchEvent(new CustomEvent('cercania:voz', { detail: { hablando: false } }));
        alTerminar?.();
        return;
      }
      const u = new SpeechSynthesisUtterance(partes.shift());
      if (voz) u.voice = voz;
      u.lang = voz?.lang || 'es-CO';
      u.rate = velocidad;
      u.onend = () => setTimeout(siguiente, 120);
      u.onerror = () => detener();
      synth.speak(u);
    };
    siguiente();
    return true;
  }

  /** Dictado. Devuelve un controlador con detener(). Pide permiso de micrófono al navegador. */
  /* Dentro del visor de Claude el micrófono lo maneja la plataforma (capacidad `dictation`). */
  let dictado = null;
  let oyente = null;
  let textoClaude = '';
  if (C.alojado) {
    setTimeout(() => C.capacidad('dictation').then((d) => {
      if (!d) return;
      dictado = d;
      d.onPartial(({ text }) => oyente?.alParcial?.((textoClaude + text).trim()));
      d.onFinal(({ text }) => { textoClaude += text; oyente?.alParcial?.(textoClaude.trim()); });
      d.onState(({ state, reason }) => {
        if (state !== 'idle' || !oyente) return;
        const o = oyente;
        oyente = null;
        if (['stopped', 'viewer_stopped', 'hidden', 'time_limit'].includes(reason || 'stopped')) o.alFinal?.(textoClaude.trim());
        else o.alError?.(reason === 'not_granted' ? 'not-allowed' : reason);
      });
    }), 0);
  }

  function escucharClaude(cb) {
    oyente = cb;
    textoClaude = '';
    dictado.start({ language: 'es' }).catch((e) => {
      if (oyente !== cb) return;
      oyente = null;
      cb.alError?.(e?.code === 'not_granted' ? 'not-allowed' : e?.code);
    });
    return { detener: () => dictado.stop() };
  }

  function escuchar({ alParcial, alFinal, alError }) {
    if (dictado) return escucharClaude({ alParcial, alFinal, alError });
    if (C.alojado || !Reconocimiento) {
      alError?.('no-soportado');
      return null;
    }
    const rec = new Reconocimiento();
    rec.lang = 'es-CO';
    rec.interimResults = true;
    rec.continuous = true;
    let final = '';
    rec.onresult = (e) => {
      let parcial = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) final += t + ' ';
        else parcial += t;
      }
      alParcial?.((final + parcial).trim());
    };
    rec.onerror = (e) => alError?.(e.error);
    rec.onend = () => alFinal?.(final.trim());
    try { rec.start(); } catch { alError?.('ocupado'); return null; }
    return { detener: () => rec.stop() };
  }

  function llenarSelector(select) {
    if (!select) return;
    const actual = select.value || vozElegida;
    select.replaceChildren(new Option('Automática · preferir Colombia', ''));
    voces().forEach((v) => select.add(new Option(`${v.name} · ${v.lang}`, v.voiceURI)));
    select.value = voces().some((v) => v.voiceURI === actual) ? actual : '';
  }

  synth?.addEventListener?.('voiceschanged', () => llenarSelector(document.querySelector('[data-pref-voz]')));

  C.voz = {
    hablar, detener, escuchar, llenarSelector,
    get disponibleDictado() { return C.alojado ? !!dictado : !!Reconocimiento; },
    set velocidad(v) { velocidad = Number(v) || 1; },
    get velocidad() { return velocidad; },
    set voz(uri) { vozElegida = uri; },
  };
})(window.Cercania);
