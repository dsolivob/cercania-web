# Conectar la web con el bot del equipo

El bot del equipo vive en <https://github.com/chechogarcia/Hackaton-GovTech-2026>: clasifica el relato con IA,
elige la ruta en la tabla de 43 rutas de los abogados y responde por WhatsApp a través de Kapso (FastAPI en Render).

Estos dos parches le agregan una entrada **`POST /web/chat`** para que el simulador de WhatsApp de esta web
converse con ese bot, con el mismo flujo que en WhatsApp.

| Archivo | Qué hace |
|---|---|
| `0001-…web-chat.patch` | Crea `whatsapp/web_chat.py`, lo conecta en `whatsapp/bot.py`, agrega `WEB_CHAT_ORIGENES` a `render.yaml` y las pruebas `tests/test_web_chat.py`. |
| `0002-…palabra-completa.patch` | Las etiquetas de los botones cortan en una palabra completa. |

## Cómo funciona `/web/chat`

- Recibe `{"sesion": "<id al azar>", "texto": "..."}` y responde `{"mensajes": [{"texto", "opciones"}]}`.
- Llama a `conversacion.atender`, la misma función de WhatsApp. La sesión se guarda como `web:<id>`,
  separada de los teléfonos.
- **Está apagado** hasta que `WEB_CHAT_ORIGENES` diga qué páginas pueden usarlo (cada mensaje gasta créditos de Claude).
- Máximo 40 mensajes por IP cada 10 minutos.
- Los PDF no se envían por la web: el mensaje avisa que se descargan en la web de Streamlit.
- No registra el contenido de los mensajes.

Pruebas: 8 nuevas pasan con el bot simulado; las de base de datos se saltan sin `TEST_DATABASE_URL`, como las demás.

## Pasos para el dueño del repositorio del bot

```powershell
git switch -c web-chat
git am ruta\a\cercania-web\integraciones\bot-equipo\*.patch
pytest tests/test_web_chat.py
git push -u origin web-chat
```

Luego, en Render, agregar la variable `WEB_CHAT_ORIGENES` con las páginas permitidas, separadas por comas.
Por ejemplo, para probar en local: `http://127.0.0.1:8000`.

## Pasos en esta web

En `public/assets/js/config.js`:

```js
botEquipoUrl: 'https://<servicio>.onrender.com/web/chat',
```

El simulador muestra la etiqueta **«bot del equipo · IA»**. Si el bot no responde, avisa y sigue con el motor
de este proyecto. El plan gratis de Render se duerme: el primer mensaje puede tardar hasta un minuto.

En la versión publicada en Claude no se puede llamar a otros servidores; ahí siempre se usa el motor local.
