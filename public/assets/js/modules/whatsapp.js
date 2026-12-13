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
    let t = esc(texto).replace(/```([\s\S]*?)```/g, (_, b) => { bloques.push(b); return `\u0000${bloques.length - 1}\u0000`; });
    t = t.replace(/\*([^*\n]+)\*/g, '<strong>$1</strong>').replace(/(^|\s)_([^_\n]+)_/g, '$1<em>$2</em>');
    return t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<pre>${bloques[i]}</pre>`);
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

  async function enviar(texto, visible = texto) {
    if (ocupado || !texto.trim()) return;
    ocupado = true;
    opciones.innerHTML = '';
    if (visible) agregar(visible, 'yo');
    const respuesta = await pedirRespuesta(texto);
    for (const m of respuesta) {
      escribiendo(true);
      await espera(Math.min(1400, 380 + m.texto.length * 4));
      escribiendo(false);
      if (m.archivo) agregarArchivo(m);
      else agregar(m.texto, 'bot');
      if (m.opciones?.length) mostrarOpciones(m.opciones);
    }
    ocupado = false;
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
