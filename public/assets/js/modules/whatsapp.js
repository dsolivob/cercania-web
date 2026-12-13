/* ==========================================================================
   Simulador del chatbot de WhatsApp. Usa, en este orden, el primer motor disponible:
   0. Dentro de la app de Streamlit del equipo: su bot, por el puente (core/streamlit.js).
   1. Bot del equipo (IA + 43 rutas de los abogados) si config.botEquipoUrl está definido.
   2. Servidor de Python de este proyecto (/api/chat).
   3. Motor local en el navegador (core/bot.js), que nunca falla.
   Si un motor remoto deja de responder, la conversación sigue con el siguiente.
   ========================================================================== */
(function (C) {
  'use strict';

  const { $, esc, toast } = C;
  const CFG = window.CERCANIA_CONFIG || {};
  const MODOS = {
    streamlit: { etiqueta: 'bot del equipo · IA', titulo: 'Respuestas del bot del equipo: IA que clasifica y 43 rutas revisadas por abogados' },
    equipo: { etiqueta: 'bot del equipo · IA', titulo: 'Respuestas del bot del equipo: IA que clasifica y 43 rutas revisadas por abogados' },
    servidor: { etiqueta: 'motor del bot', titulo: 'Respuestas del servidor (mismo motor que WhatsApp)' },
    local: { etiqueta: 'demo local', titulo: 'Motor local en el navegador' },
  };
  let mensajes, opciones, form, input, estadoTxt;
  let motorLocal = C.bot.crearMotor();
  const nuevaSesion = () => crypto.randomUUID?.() || `s-${Date.now().toString(36)}-${String(Math.random()).slice(2, 10)}`;
  let sesion = nuevaSesion();
  let modo = 'local';
  let ocupado = false;
  let iniciado = false;

  function ponerModo(nuevo) {
    modo = nuevo;
    const el = $('[data-chat-modo]');
    el.textContent = MODOS[nuevo].etiqueta;
    el.title = MODOS[nuevo].titulo;
    actualizarMic();
  }

  /** Bot del equipo. El plan gratis de Render se duerme: el primer mensaje puede tardar ~1 minuto. */
  async function pedirAlEquipo(texto) {
    const control = new AbortController();
    const limite = setTimeout(() => control.abort(), 75000);
    const aviso = setTimeout(() => toast('Despertando al bot del equipo… la primera respuesta puede tardar hasta un minuto.', 6000), 5000);
    try {
      const r = await fetch(CFG.botEquipoUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sesion, texto }),
        signal: control.signal,
      });
      if (r.status === 429) return [{ texto: 'Has enviado muchos mensajes seguidos. Espera unos minutos y vuelve a intentarlo.', opciones: [] }];
      if (!r.ok) throw new Error(r.status);
      return (await r.json()).mensajes;
    } finally {
      clearTimeout(limite);
      clearTimeout(aviso);
    }
  }

  /** Bot del equipo dentro de su propia app de Streamlit: mismo proceso, sin red de por medio. */
  async function pedirAStreamlit(texto) {
    const r = await C.streamlit.pedir('chat', { sesion, texto });
    if (!r || r.error) throw new Error(r ? r.error : 'sin respuesta');
    return r.mensajes;
  }

  async function pedirAlServidor(texto) {
    const r = await fetch('api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sesion, texto }) });
    if (!r.ok) throw new Error(r.status);
    return (await r.json()).mensajes;
  }

  /** Formato de WhatsApp: *negrita*, _cursiva_, ```bloque```. El texto se escapa antes. */
  function formato(texto) {
    const bloques = [];
    const guardar = (h) => { bloques.push(h); return `\u0000${bloques.length - 1}\u0000`; };
    let t = esc(texto).replace(/```([\s\S]*?)```/g, (_, b) => guardar(`<pre>${b}</pre>`));
    // Enlaces: los de Google Maps se leen como «Ver en el mapa»; los demás, cortos.
    t = t.replace(/https?:\/\/[^\s<]+/g, (url) => {
      const limpio = url.replace(/^https?:\/\//, '');
      const txt = /google\.[a-z.]+\/maps/.test(url) ? '📍 Ver en el mapa' : (limpio.length > 38 ? `${limpio.slice(0, 36)}…` : limpio);
      return guardar(`<a href="${url}" target="_blank" rel="noopener">${txt}</a>`);
    });
    t = t.replace(/\*([^*\n]+)\*/g, '<strong>$1</strong>').replace(/(^|\s)_([^_\n]+)_/g, '$1<em>$2</em>');
    return t.replace(/\u0000(\d+)\u0000/g, (_, i) => bloques[i]);
  }

  const hora = () => new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });

  function agregar(texto, quien) {
    const el = document.createElement('div');
    el.className = `msg msg--${quien}`;
    el.innerHTML = `${formato(texto)}<time>${hora()}${quien === 'yo' ? ' ✓✓' : ''}</time>`;
    mensajes.append(el);
    mensajes.scrollTop = mensajes.scrollHeight;
  }

  /** Un PDF que manda el bot (sus pasos, el resumen para quien atiende): se descarga desde el chat. */
  function agregarArchivo(m) {
    const bytes = Uint8Array.from(atob(m.archivo.pdf), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const el = document.createElement('div');
    el.className = 'msg msg--bot msg--archivo';
    el.innerHTML = `<a href="${url}" download="${esc(m.archivo.nombre)}">📄 <strong>${esc(m.archivo.nombre)}</strong></a>`
      + `<span>${formato(m.texto)}</span><time>${hora()}</time>`;
    mensajes.append(el);
    mensajes.scrollTop = mensajes.scrollHeight;
  }

  function escribiendo(mostrar) {
    $('.msg--escribiendo', mensajes)?.remove();
    estadoTxt.textContent = mostrar ? 'escribiendo…' : 'en línea';
    if (!mostrar) return;
    const el = document.createElement('div');
    el.className = 'msg msg--bot msg--escribiendo';
    el.setAttribute('aria-label', 'cercanIA está escribiendo');
    el.innerHTML = '<i></i><i></i><i></i>';
    mensajes.append(el);
    mensajes.scrollTop = mensajes.scrollHeight;
  }

  function mostrarOpciones(lista) {
    opciones.innerHTML = '';
    lista.forEach((o) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = o.titulo;
      if (o.descripcion) b.title = o.descripcion;
      b.dataset.id = o.id;
      opciones.append(b);
    });
  }

  const espera = (ms) => new Promise((r) => setTimeout(r, C.menosMovimiento() ? 0 : ms));

  async function pedirRespuesta(texto) {
    if (modo === 'streamlit') {
      try {
        return await pedirAStreamlit(texto);
      } catch {
        ponerModo('local');
        toast('No pudimos hablar con el bot del equipo. Seguimos con el motor de esta página.', 5000);
        return [{ texto: '_El bot del equipo no respondió. Empecemos de nuevo con el motor de esta página._', opciones: [] }, ...(await pedirRespuesta('hola'))];
      }
    }
    if (modo === 'equipo') {
      try {
        return await pedirAlEquipo(texto);
      } catch {
        ponerModo((await C.hayServidor()) ? 'servidor' : 'local');
        toast('No pudimos hablar con el bot del equipo. Seguimos con el motor de esta página.', 5000);
        // El otro motor no conoce esta conversación: empieza desde el saludo.
        return [{ texto: '_El bot del equipo no respondió. Empecemos de nuevo con el motor de esta página._', opciones: [] }, ...(await pedirRespuesta('hola'))];
      }
    }
    if (modo === 'servidor') {
      try {
        return await pedirAlServidor(texto);
      } catch {
        ponerModo('local');
        toast('Se perdió la conexión con el servidor. Seguimos con el motor local.');
      }
    }
    return motorLocal.responder(texto);
  }

  async function mostrarRespuesta(respuesta) {
    for (const m of respuesta) {
      escribiendo(true);
      await espera(Math.min(1400, 380 + m.texto.length * 4));
      escribiendo(false);
      if (m.archivo) agregarArchivo(m);
      else agregar(m.texto, 'bot');
      if (m.opciones?.length) mostrarOpciones(m.opciones);
    }
  }

  async function enviar(texto, visible = texto) {
    if (ocupado || !texto.trim()) return;
    ocupado = true;
    opciones.innerHTML = '';
    if (visible) agregar(visible, 'yo');
    await mostrarRespuesta(await pedirRespuesta(texto));
    ocupado = false;
  }

  /* ---------- Notas de voz ----------
     Dentro de Streamlit se graba el audio y lo escucha el bot del equipo (igual que en WhatsApp:
     se pasa a texto y no se guarda). En los demás modos, el dictado del navegador escribe el mensaje. */
  const MAX_GRABACION = 120000;
  let grabacion = null; // { detener(enviar) }
  let reloj = null;

  const puedeGrabar = () => !!(window.MediaRecorder && navigator.mediaDevices?.getUserMedia);
  const usaGrabadora = () => modo === 'streamlit' && puedeGrabar();

  function actualizarMic() {
    const mic = $('[data-chat-mic]');
    if (!mic) return;
    mic.hidden = !(usaGrabadora() || C.voz?.disponibleDictado);
  }

  function estadoGrabando(si, texto = 'Grabando… toca ■ para enviar') {
    const mic = $('[data-chat-mic]');
    const aviso = $('[data-chat-grabando]');
    form.classList.toggle('grabando', si);
    aviso.hidden = !si;
    mic.setAttribute('aria-pressed', String(si));
    mic.setAttribute('aria-label', si ? 'Detener y enviar la nota de voz' : 'Grabar una nota de voz');
    clearInterval(reloj);
    if (!si) return;
    aviso.lastChild.textContent = ` ${texto}`;
    const inicio = Date.now();
    const tiempo = $('[data-chat-tiempo]');
    const pintar = () => { const s = Math.floor((Date.now() - inicio) / 1000); tiempo.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
    pintar();
    reloj = setInterval(pintar, 500);
  }

  const aBase64 = (blob) => new Promise((ok, mal) => {
    const lector = new FileReader();
    lector.onload = () => ok(String(lector.result).split(',')[1] || '');
    lector.onerror = mal;
    lector.readAsDataURL(blob);
  });

  async function enviarAudio(blob, segundos) {
    if (ocupado) return;
    ocupado = true;
    opciones.innerHTML = '';
    agregar(`Nota de voz · ${segundos} s`, 'yo');
    const burbuja = mensajes.lastElementChild;
    burbuja.classList.add('msg--voz');
    escribiendo(true);
    try {
      const r = await C.streamlit.pedir('audio', { sesion, audio: await aBase64(blob), tipo: blob.type }, 120000);
      if (!r || r.error) throw new Error(r ? r.error : 'sin respuesta');
      escribiendo(false);
      if (r.dicho) burbuja.firstChild.replaceWith(document.createTextNode(`«${r.dicho}»`));
      await mostrarRespuesta(r.mensajes);
    } catch {
      escribiendo(false);
      agregar('No pude escuchar tu nota de voz. Inténtalo otra vez o escríbeme.', 'bot');
    }
    ocupado = false;
  }

  async function grabarAudio() {
    let flujo;
    try {
      flujo = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      toast('No pudimos usar el micrófono. Revisa el permiso del navegador o escribe tu mensaje.', 5000);
      return;
    }
    const tipo = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
    const rec = new MediaRecorder(flujo, tipo ? { mimeType: tipo } : undefined);
    const partes = [];
    const inicio = Date.now();
    let mandar = true;
    rec.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
    rec.onstop = () => {
      flujo.getTracks().forEach((t) => t.stop());
      clearTimeout(tope);
      grabacion = null;
      estadoGrabando(false);
      const segundos = Math.max(1, Math.round((Date.now() - inicio) / 1000));
      if (mandar && partes.length) enviarAudio(new Blob(partes, { type: (rec.mimeType || tipo || 'audio/webm').split(';')[0] }), segundos);
    };
    const tope = setTimeout(() => rec.state === 'recording' && rec.stop(), MAX_GRABACION);
    rec.start();
    grabacion = { detener: (enviarla = true) => { mandar = enviarla; if (rec.state === 'recording') rec.stop(); } };
    estadoGrabando(true);
  }

  function dictar() {
    let ultimo = '';
    const control = C.voz.escuchar({
      alParcial: (t) => { ultimo = t; input.value = t; },
      alFinal: (t) => {
        grabacion = null;
        estadoGrabando(false);
        const texto = (t || ultimo).trim();
        input.value = '';
        if (texto) enviar(texto);
      },
      alError: () => { grabacion = null; estadoGrabando(false); toast('No pudimos usar el micrófono. Escribe tu mensaje, por favor.', 4500); },
    });
    if (!control) return;
    grabacion = { detener: () => control.detener() };
    estadoGrabando(true, 'Te escucho… toca ■ para enviar');
  }

  function alternarMic() {
    if (grabacion) { grabacion.detener(); return; }
    if (ocupado) return;
    if (usaGrabadora()) grabarAudio();
    else if (C.voz?.disponibleDictado) dictar();
  }

  async function arrancar() {
    if (iniciado) return;
    iniciado = true;
    // En el visor de Claude no se puede llamar a otros servidores: ahí siempre es el motor local.
    if (C.streamlit?.activo) ponerModo('streamlit');
    else if (CFG.botEquipoUrl && !C.alojado) ponerModo('equipo');
    else ponerModo((await C.hayServidor()) ? 'servidor' : 'local');
    enviar('hola', '');
  }

  function reiniciar() {
    grabacion?.detener(false);
    mensajes.innerHTML = '';
    opciones.innerHTML = '';
    motorLocal = C.bot.crearMotor();
    sesion = nuevaSesion();
    ocupado = false;
    enviar('hola', '');
  }

  function iniciar() {
    mensajes = $('[data-chat-mensajes]');
    opciones = $('[data-chat-opciones]');
    form = $('[data-chat-form]');
    input = $('#chat-texto');
    estadoTxt = $('[data-chat-estado]');

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const t = input.value.trim();
      if (!t) return;
      input.value = '';
      enviar(t);
    });
    opciones.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) enviar(b.dataset.id, b.textContent);
    });
    $('[data-chat-reiniciar]').addEventListener('click', reiniciar);
    $('[data-chat-mic]').addEventListener('click', alternarMic);

    // Enlace a WhatsApp real (si el número del bot ya está configurado)
    const cfg = window.CERCANIA_CONFIG || {};
    const link = $('[data-wa-link]');
    if (cfg.whatsappNumero) {
      link.href = `https://wa.me/${cfg.whatsappNumero}?text=${encodeURIComponent(cfg.whatsappSaludo || 'Hola')}`;
    } else {
      link.removeAttribute('target');
      link.addEventListener('click', (e) => {
        e.preventDefault();
        toast('El número del bot se activa al publicarlo. Mientras tanto, pruébalo en este teléfono.', 4500);
        input.focus();
      });
    }

    // Arranca cuando el teléfono entra en pantalla
    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver((ent) => { if (ent.some((x) => x.isIntersecting)) { arrancar(); obs.disconnect(); } }, { threshold: 0.3 });
      obs.observe($('.telefono'));
    } else {
      arrancar();
    }
  }

  C.whatsapp = { iniciar };
})(window.Cercania);
