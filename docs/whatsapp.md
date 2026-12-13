# Chatbot de WhatsApp · puesta en marcha

El bot usa la **WhatsApp Cloud API** de Meta. El servidor (`server/app.py`) expone el webhook en `/webhook`.

## 1. Modo simulado (por defecto)
Sin credenciales el servidor arranca en modo **SIMULADO**: procesa los eventos y registra en consola que *habría*
enviado un mensaje, sin enviar nada. Sirve para desarrollar sin tocar usuarios reales.

Probar con un evento falso:

```powershell
$body = '{"entry":[{"changes":[{"value":{"messages":[{"id":"wamid.1","from":"573001112233","type":"text","text":{"body":"hola"}}]}}]}]}'
Invoke-WebRequest http://127.0.0.1:8000/webhook -Method POST -Body $body -ContentType application/json
```

## 2. Credenciales de Meta
1. En <https://developers.facebook.com> crea una app de tipo *Business* y agrega el producto **WhatsApp**.
2. En *WhatsApp › API Setup* copia el **token de acceso** y el **Phone number ID**.
3. En *App settings › Basic* copia el **App Secret** (para validar la firma de cada evento).
4. Copia `.env.example` a `.env` y completa:

```
WHATSAPP_TOKEN=...
WHATSAPP_PHONE_NUMBER_ID=...
WHATSAPP_VERIFY_TOKEN=una-frase-secreta-que-tu-inventas
WHATSAPP_APP_SECRET=...
```

> El archivo `.env` está en `.gitignore`. Nunca lo subas al repositorio ni pongas el token en `public/`.

## 3. Exponer el webhook
Meta necesita una URL **HTTPS** pública. En desarrollo puedes usar un túnel (por ejemplo `cloudflared` o `ngrok`)
hacia `http://127.0.0.1:8000`. En *WhatsApp › Configuration › Webhook*:

- **Callback URL:** `https://TU-DOMINIO/webhook`
- **Verify token:** el mismo valor de `WHATSAPP_VERIFY_TOKEN`
- Suscribe el campo **messages**.

## 4. Publicar el número en la web
En `public/assets/js/config.js` pon `whatsappNumero: '57XXXXXXXXXX'`. El botón «Abrir en WhatsApp» abrirá el chat.

## Qué sabe hacer el bot

| Entrada | Respuesta |
|---|---|
| `hola` / `menú` | Bienvenida, permiso de datos y menú (lista interactiva de 6 opciones) |
| `1` Contar mi problema | Relato libre → «Esto fue lo que entendí» → ruta, papeles en orden y sede |
| `2` Pedir documentos | Derecho de petición guiado → escrito completo, versión fácil, número `CER-…` y código |
| `3` Consultar mi caso | Estado, eventos y días hábiles. **Titularidad:** mismo celular o código de 4 dígitos |
| `4` Entender una carta | Explicación en palabras simples y glosario |
| `5` ¿Dónde queda? | Sedes con dirección, horario y fuente |
| `6` Hablar con alguien | Derivación a una persona del equipo |
| `urgente` (en cualquier paso) | Líneas 123, 155, 141, 122 |
| `borrar` | Olvida la conversación |

Detalles técnicos:
- Hasta 3 opciones → botones; de 4 a 10 → lista; más → texto numerado (límites de la Cloud API).
- Idempotencia: un mismo `message id` no se responde dos veces.
- Firma `X-Hub-Signature-256` validada con `WHATSAPP_APP_SECRET`.
- Audios, fotos y documentos reciben un aviso amable (la transcripción requiere un proveedor aprobado).
- Las conversaciones expiran tras `SESION_MINUTOS` de inactividad (30 por defecto).

## Casos demo para consultar
| Número | Código | Celular titular |
|---|---|---|
| CER-2026-0001 | 4821 | 573100002001 |
| CER-2026-0027 | 7310 | 573100002027 |
| CER-2026-0010 | 1907 | 573100002010 (plazo vencido → tutela) |
| CER-2026-0029 | 5562 | 573100002029 (resuelto) |
