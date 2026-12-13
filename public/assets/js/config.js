/* ==========================================================================
   Configuración pública de la web (sin secretos).
   Los tokens de WhatsApp van SOLO en el archivo .env del servidor.
   ========================================================================== */
window.CERCANIA_CONFIG = {
  /** Número del bot en formato internacional, sin + ni espacios. Ej: '573001234567'. Vacío = aún no publicado. */
  whatsappNumero: '',
  /** Mensaje con el que se abre la conversación en WhatsApp. */
  whatsappSaludo: 'Hola',
  /**
   * Bot del equipo (repo Hackaton-GovTech-2026, FastAPI en Render), entrada /web/chat.
   * Ej: 'https://a-que-puerta-toco-whatsapp.onrender.com/web/chat'. Vacío = usar el motor de este proyecto.
   * El bot solo responde si esta página está en su variable WEB_CHAT_ORIGENES.
   */
  botEquipoUrl: '',
};
