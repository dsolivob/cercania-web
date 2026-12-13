# cercanIA · Tu derecho, más cerca

Plataforma de orientación legal gratuita en lenguaje claro para Colombia. Una persona cuenta su problema
(hablando, escribiendo o con un formulario), confirma lo que entendimos, recibe su ruta (qué hacer, adónde ir,
qué papeles llevar), redacta un **derecho de petición** si le falta un documento y sigue su caso en
**Mi Pasaporte**. Todo también por **WhatsApp**.

**Ver la web sin instalar nada:** <https://claude.ai/artifact/AJq8ESQfkTZkFUdm5hSRft>

> Prototipo con **datos ficticios** de demostración (Hackatón GovTech 2026). Es una orientación, no la decisión de un juez.

## Para el equipo: descargar y mantenerse al día

1. Instala [Git](https://git-scm.com/downloads) y, para el servidor, [Python 3.10+](https://www.python.org/downloads/).
2. Acepta la invitación al repositorio que te llega por correo desde GitHub.
3. Descarga el proyecto (una sola vez):
   ```powershell
   git clone https://github.com/dsolivob/cercania-web.git
   cd cercania-web
   ```
4. Cada vez que vayas a trabajar, trae los cambios nuevos:
   ```powershell
   git pull
   ```
5. Para proponer cambios, trabaja en una rama y abre un *pull request* en GitHub:
   ```powershell
   git switch -c mi-cambio
   git add .
   git commit -m "Describe el cambio"
   git push -u origin mi-cambio
   ```

> **Nunca subas `.env`**: tiene las claves de WhatsApp. Ya está en `.gitignore`; cada persona crea el suyo desde `.env.example`.

## Probarlo

### Opción A · Abrir el archivo (sin instalar nada)
Doble clic en `public/index.html`. Todo funciona en el navegador; el chat de WhatsApp usa el motor local.

### Opción B · Con el servidor (recomendado)
Requiere Python 3.10+ y **ninguna librería externa**.

```powershell
py server/app.py          # Windows (o doble clic en iniciar.bat)
python3 server/app.py     # macOS / Linux
```

Abre <http://127.0.0.1:8000>. El simulador de WhatsApp de la página usa entonces el **mismo motor de Python**
que responde en WhatsApp real (la etiqueta del teléfono dice «motor del bot»).

### Probar el bot en la terminal
```powershell
py scripts/simular_chat.py 573100002027
```

### Pruebas
```powershell
py -m unittest discover -s server/tests -t .
```

## Qué incluye

| Módulo | Qué hace |
|---|---|
| **Contar mi problema** | Relato por voz (dictado del navegador), texto o formulario guiado → «Esto fue lo que entendimos» → detección de peligro → ruta con documentos en orden y sede. Doble salida: memo ciudadano y diagnóstico técnico para el funcionario. |
| **Pedir un documento (PQR)** | Asistente de 4 pasos que redacta el derecho de petición (Ley 1755 de 2015), calcula 10 o 15 días hábiles con festivos de Colombia, permite copiar, descargar, imprimir y registrar el número de recibido. |
| **Entender una carta** | Explica oficios y respuestas en palabras simples, resalta términos difíciles y propone la siguiente acción. |
| **Mi Pasaporte** | Consulta segura por número + código, anillo de días hábiles, línea de tiempo, alerta de vencimiento y borrador de tutela. |
| **Chatbot de WhatsApp** | Webhook de WhatsApp Cloud API: permiso de datos, menú, orientación, PQR, consulta de caso con verificación de titularidad, cartas, sedes, contacto humano, urgencias y `BORRAR`. |
| **Observatorio** | Mapa coroplético por departamento, ranking, KPIs y Sandbox «¿Qué pasaría si…?». |
| **A tu manera** | Letra grande, alto contraste, lectura fácil, menos movimiento, velocidad y voz de lectura. |

Diseño: identidad del *Brand Toolkit* de cercanIA (verde #075638, salvia, menta, terracota), tipografías Baloo 2 + Nunito,
**liquid glass** (desenfoque + refracción SVG + brillo especular que sigue al puntero) en los botones de función,
View Transitions entre pasos, apariciones al hacer scroll, botones magnéticos, parallax y barra de lectura.
Todo respeta `prefers-reduced-motion`.

## Estructura

```
cercania-web/
├── public/                    # Web estática (se puede abrir con doble clic)
│   ├── index.html
│   └── assets/
│       ├── css/               # tokens · base · glass · components · sections · animations
│       ├── js/
│       │   ├── config.js      # número público del bot (sin secretos)
│       │   ├── core/          # utils, nlu, voz, motion, a11y, store, legal, bot (motor local)
│       │   ├── modules/       # asistente, pqr, carta, pasaporte, whatsapp, observatorio
│       │   └── app.js         # punto de entrada
│       ├── data/              # cercania-data.js (GENERADO desde /data)
│       └── img/
├── server/                    # Backend Python sin dependencias
│   ├── app.py                 # servidor HTTP + rutas
│   ├── config.py              # variables de entorno / .env
│   ├── bot/                   # engine.py (máquina de estados) · nlu.py
│   ├── services/              # casos, pqr, cartas, días hábiles, datos
│   ├── whatsapp/              # client.py (Graph API) · webhook.py (verificación, firma)
│   └── tests/
├── data/                      # Fuente única de datos (JSON/CSV/GeoJSON)
├── scripts/                   # build_data.py · simular_chat.py
└── docs/                      # arquitectura.md · whatsapp.md
```

Si cambias algo en `/data`, regenera el paquete de la web:

```powershell
py scripts/build_data.py
```

## Conectar con el bot del equipo
El simulador de WhatsApp puede usar el bot del repositorio
[Hackaton-GovTech-2026](https://github.com/chechogarcia/Hackaton-GovTech-2026) (IA + 43 rutas de los abogados).
Ver [integraciones/bot-equipo](integraciones/bot-equipo/README.md).

## Conectar WhatsApp real
Ver [docs/whatsapp.md](docs/whatsapp.md). En resumen: copia `.env.example` a `.env`, pon tu token y el ID del número
de WhatsApp Cloud API, expón el puerto con un túnel HTTPS y registra `https://…/webhook` en Meta.

## Privacidad
- Los datos de casos viven solo en memoria (se olvidan al cerrar la pestaña o reiniciar el servidor).
- Permiso separado para orientar, usar el micrófono y redactar escritos (Ley 1581 de 2012).
- cercanIA **no presenta** escritos a nombre de la persona: ella los radica y registra el recibido.
- El servidor no registra el contenido de los mensajes, solo metadatos.
