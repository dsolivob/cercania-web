/* ==========================================================================
   Simulador del chatbot de WhatsApp.
   - Con el servidor de Python activo: usa el mismo motor del bot real (/api/chat).
   - Abierto como archivo: usa el motor local (core/bot.js).
   ========================================================================== */
(function (C) {
  'use strict';

  const { $, esc, toast } = C;
  let mensajes, opciones, form, input, estadoTxt;
  let motorLocal = C.bot.crearMotor();
  let sesion = crypto.randomUUID?.() || String(Math.random()).slice(2);
  let usarServidor = false;
  let ocupado = false;
  let iniciado = false;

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
    if (usarServidor) {
      try {
        const r = await fetch('api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sesion, texto }) });
        if (!r.ok) throw new Error(r.status);
        return (await r.json()).mensajes;
      } catch {
        usarServidor = false;
        $('[data-chat-modo]').textContent = 'demo local';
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
      agregar(m.texto, 'bot');
      if (m.opciones?.length) mostrarOpciones(m.opciones);
    }
    ocupado = false;
  }

  async function arrancar() {
    if (iniciado) return;
    iniciado = true;
    const srv = await C.hayServidor();
    usarServidor = !!srv;
    $('[data-chat-modo]').textContent = usarServidor ? 'motor del bot' : 'demo local';
    $('[data-chat-modo]').title = usarServidor ? 'Respuestas del servidor (mismo motor que WhatsApp)' : 'Motor local en el navegador';
    enviar('hola', '');
  }

  function reiniciar() {
    mensajes.innerHTML = '';
    opciones.innerHTML = '';
    motorLocal = C.bot.crearMotor();
    sesion = crypto.randomUUID?.() || String(Math.random()).slice(2);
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
