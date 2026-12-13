# Arquitectura

## Principios (de la documentación del equipo)
- Una pregunta por pantalla, trato de «tú», frases cortas, español de Colombia.
- Inicio con dos acciones principales: **Necesito ayuda** y **Ver mi caso**. Escuchar, accesibilidad y urgencias son auxiliares.
- La urgencia se prioriza en cualquier paso (relato, carta, PQR).
- Doble salida: memo ciudadano en lenguaje claro + diagnóstico técnico para el funcionario.
- Sin integración institucional, el escrito se descarga/imprime y la persona lo radica; luego registra el recibido.
  «Abrir un enlace no acredita entrega».
- Consulta del caso protegida por titularidad (número + código, o mismo celular en WhatsApp).
- Sin datos de casos en URL, consola, localStorage ni métricas. Solo las preferencias de accesibilidad se recuerdan.

## Flujo de datos

```
/data (JSON, CSV, GeoJSON) ──► scripts/build_data.py ──► public/assets/data/cercania-data.js ──► web
          │
          └────────────────► server/services/datos.py ──► bot (WhatsApp + /api/chat)
```

La web y el bot comparten la **misma fuente de datos**. La lógica del bot existe en Python (`server/bot/engine.py`,
canónica) y en JavaScript (`public/assets/js/core/bot.js`) para que la web funcione abierta como archivo.
Cuando la web la sirve el backend, el simulador usa el motor de Python vía `/api/chat`.

## API

| Método | Ruta | Uso |
|---|---|---|
| GET | `/webhook` | Verificación de suscripción de Meta (`hub.verify_token`) |
| POST | `/webhook` | Eventos de WhatsApp (firma `X-Hub-Signature-256`) |
| POST | `/api/chat` | `{sesion, texto}` → `{mensajes:[{texto, opciones}]}` |
| POST | `/api/casos` | `{radicado, codigo}` → caso + plazo (sin código ni celular en la respuesta) |
| GET | `/api/salud` | Estado y modo de WhatsApp |

## Días hábiles
`server/services/dias_habiles.py` y `core/utils.js` cuentan lunes a viernes excluyendo los festivos de
`data/festivos_co.json` (2026–2027). Es una **estimación**: el plazo real corre desde el recibido de la entidad.
Documentos e información: 10 días hábiles; demás peticiones: 15 (art. 14, Ley 1755 de 2015).

## Sandbox del observatorio (supuestos ilustrativos)
- Atenciones por nueva Casa de Justicia = promedio del departamento (o nacional si no hay dato).
- 35 % de esas atenciones se resuelven por MASC; 25 % de las orientaciones por WhatsApp evitan un litigio.
- Costo evitado por litigio: COP 2.900.000. Tope: 50 % de la demanda de justicia del departamento.
No es una proyección oficial; los parámetros están en `observatorio.js` (`SUPUESTOS`).

## Pendiente para producción
- Motor de orientación real del equipo (las 43 fichas por `ruta_id`) en lugar del clasificador por palabras clave.
- Almacenamiento persistente con cifrado y autenticación del equipo para Mi Pasaporte.
- Transcripción de notas de voz de WhatsApp con un proveedor aprobado.
- Portal de entidades con roles.
- Validar política de datos, sedes y contactos con las fuentes vigentes.
