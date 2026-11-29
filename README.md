# Banca Agéntica · Equipo Piedra-hito

Agente de ahorro cotidiano por WhatsApp sobre Belo. Proyecto del equipo Piedra-hito para el
Hackathon 30X Makers (27 al 29 de noviembre de 2026), reto **Banca agéntica** de Belo.

**Demo:** https://banca-agentica-sandy.vercel.app (chat en `/chat`, panel de demo en `/panel`)

### Para los jueces: qué pueden probar y cómo

| Qué | Cómo lo prueban ustedes |
|---|---|
| El agente completo | En el chat web, https://banca-agentica-sandy.vercel.app/chat, con "Prueba la demo en 4 pasos" (llega el pago, sube el dólar, pasa un día, reiniciar). Es el mismo agente que en WhatsApp |
| La aprobación con código | El link "Aprobar en Belo" abre `/aprobar`. El código le llega al correo de Francisco (el del equipo); ustedes lo ven pulsando **"¿No tienes ese correo? Ver el código de la demo"** en esa misma pantalla |
| WhatsApp | Se ve en el video. Por las reglas de Meta, el número de prueba solo responde a números registrados (máximo 5) y el agente solo acepta órdenes del número de Francisco |
| Facturas | Pegando el texto de una cuenta de cobro en el chat, o con el botón de factura (foto o PDF). La entrada por correo usa el Gmail del equipo, así que no la pueden probar directamente |
| Belo | La demo usa un Belo simulado que habla el MCP de Belo con sus mismas herramientas (`docs/belo-mcp.md`). La transferencia con una cuenta real se ve en el video. Para conectarse por MCP a `/api/belo-mcp` hace falta un token: pídanlo por un issue del repositorio |
| Resumen, historial y reglas | `/resumen`, `/historial` y `/reglas`. Lo que el agente mueve con aprobación aparece ahí |
| Correrlo en su computador | Ver "Cómo correrlo": sin ninguna llave corre con el Belo simulado y sin IA |

**La demo publicada es compartida (D29).** Todos los navegadores y WhatsApp ven el mismo Francisco. Si al entrar
hay una propuesta de otra persona esperando respuesta, contéstenla con "no, gracias" o pulsen **Reiniciar** en
`/panel` (vuelve todo al inicio, para todos). La papelera del chat también vacía la conversación de todos. Con `DEMO_PER_SESSION=1` cada navegador tendría su propio Francisco (D16).

**Si la IA no responde.** La conversación libre y la lectura de fotos usan Gemini con su cuota gratuita. Si se
agota, el agente sigue funcionando con reglas: siempre entiende los botones del chat, la guía de 4 pasos y las
frases del menú (escriban *menú*). Las cifras nunca dependen de la IA.

### WhatsApp o chat web

- **WhatsApp funciona** con la API oficial de Meta (WhatsApp Cloud API) y se ve en el video. Por las reglas
  de Meta, un número de prueba solo le responde a números registrados como destinatarios (máximo 5, cada
  uno confirmado con un código), y por seguridad el agente solo acepta órdenes del número vinculado a
  Francisco. Por eso no está abierto al público.
- **Para probarlo ustedes, usen el chat web: https://banca-agentica-sandy.vercel.app/chat.** Es el mismo
  agente, con las mismas reglas, los mismos topes y la misma aprobación en `/aprobar`. En producción todos
  comparten el mismo Francisco que WhatsApp (D29): lo que uno hace se ve en todos los navegadores, y
  "Reiniciar" en el panel vuelve la demo al inicio para todos. Con `DEMO_PER_SESSION=1` cada navegador
  vuelve a tener su propio Francisco (D16).

> Estado: versión entregada en el hackathon (29 nov). Lo que corre y lo que falta está en
> [docs/ESTADO.md](docs/ESTADO.md).

## Qué hace

Francisco trabaja remoto para una empresa de afuera y le pagan en dólares (USDT) a su Belo. Vive en
WhatsApp y cada mes tiene que decidir cuánto cambiar a pesos, cuánto guardar para impuestos y qué
pagar primero. Lo más fácil es cambiar todo de una vez, y así pierde la protección en dólares.

El agente le ayuda desde el chat que ya usa, con reglas que él fija:

1. **Le llega el pago y se lo reparte.** Propone apartar 15% para impuestos y 20% para ahorro (se
   quedan en dólares, marcados en sobres), cambiar a pesos solo lo que necesita para el mes y dejar
   el resto libre en dólares.
2. **Le avisa cuando el dólar está alto.** Si pasa 3% sobre el promedio del mes, propone cambiar la
   mitad de lo libre y le dice cuánto más recibe. Compara con el promedio y no promete nada sobre el
   futuro. Avisa como mucho una vez al día.
3. **Le recuerda los pagos fijos** (internet, arriendo) un día antes y le propone pagarlos por belotag.
4. **Le manda un resumen** el 15 y el último día del mes, o cuando escribe *resumen*.
5. **Conversa como un amigo y resuelve.** Entiende frases libres, recuerda lo último que hablaron y
   recomienda. Tiene herramientas que usan los datos reales de Francisco: "¿cómo está el dólar?", "quiero
   ahorrar más" (y "sube el ahorro a 25%"), "quiero ahorrar para un viaje a Cartagena de 2 millones"
   (crea la meta y le dice en cuántos meses la logra), "aparta 200 mil para el viaje", "cambia 100
   dólares a pesos", "¿en qué he gastado?", "¿qué pagos tengo?" y "recuérdame pagar Netflix el 4".
   La IA solo elige la herramienta y acompaña: las cifras las calcula siempre el motor, y lo que mueve
   plata se aprueba en Belo.

Francisco responde con palabras ("sí, adelante", "después", "no, gracias"). Cada operación se aprueba en
Belo con link y código, como cualquier operación de Belo. Con **por qué** ve la regla y la cuenta de
cualquier propuesta. También responde "saldo", "metas", "¿me alcanza para X?", "mándale 50 mil a mamá"
y "divide 180 mil entre 4, pagó @sofi", y lee cuentas de cobro con alertas desde el panel.

Además se le puede preguntar por lo que ya pasó: *¿qué pagos hiciste?*, *mis movimientos*, *¿cuánto le he enviado a
mamá?* o *mis contactos*, también con frases libres ("dame la lista de usuarios y movimientos pasados"). Todo lo que mueve
queda en el historial de pagos (Supabase) y en el resumen (D30, D32, D33). "Borra el chat" o la papelera vacían la
conversación, sin tocar la plata.

## Cómo cumple el reto

| Requisito | Cómo lo cumplimos |
|---|---|
| Reglas claras | Cada propuesta sale de una regla de Francisco (reparto del pago, alerta de tasa, recordatorio de pago) con topes diario y mensual. Los montos los calcula un motor determinista con `decimal.js`, nunca la IA |
| Control humano | Nada se ejecuta sin su "sí" y la aprobación con código en Belo. Las propuestas vencen a los 15 min y cada operación pasa por una máquina de estados con idempotencia. Nunca hay dos propuestas esperando a la vez: la alerta y el recordatorio esperan su turno, y si llega el pago la anterior se vence sin mover nada, para que un "sí" no quede ambiguo |
| Transparencia | Cada propuesta trae la regla, los datos usados, la cuenta (`USD 1.800 − 15% impuestos (USD 270) − 20% ahorro (USD 360) − libres (USD 420) = USD 750 × $4.000 = $3.000.000`) y el saldo final |

La IA tiene barandales: solo puede pedir una acción de una lista cerrada que se valida con Zod, su
texto no puede traer cifras, links ni pedir códigos (si los trae se descarta), solo habla de la plata
de Francisco y, si falla, el agente sigue con comandos y plantillas.

## Construido con

- **Next.js 15 y TypeScript** en **Vercel**, con **Supabase** (Postgres) para el estado de la demo.
- **MCP de Belo**: la app consulta, cotiza y confirma con las herramientas de Belo (`belo_get_balances`,
  `belo_preview_swap`, `belo_confirm_transfer`…), hoy sobre un Belo simulado con las mismas formas (D14).
- **WhatsApp Cloud API de Meta** y un chat web con el mismo agente.
- **Gemini** solo para entender frases y conversar; las cifras las calcula un motor con **decimal.js**.
- **Zod** para validar, **Vitest** y **fast-check** para las pruebas (más de 1.300).

## Cómo correrlo

Necesitas Node.js 22.12 o superior.

```bash
npm ci
cp .env.example .env.local   # sin llaves corre con Belo simulado y sin IA
npm run dev
```

Abre http://localhost:3000.

Lo probamos con un clon limpio, sin llaves (dom 29 nov): `npm ci`, las pruebas (`npm test`, más de 1.300) y
`next build` pasan. Con npm 11 puede salir un aviso de "install-scripts" sin aprobar: no hace falta aprobarlos
para correr la demo ni las pruebas.

| Ruta | Qué es |
|---|---|
| `/` | Inicio: qué es, links al chat, al panel, a las reglas y a los perfiles, cómo probarlo y los saldos de Francisco |
| `/chat` | Chat web, el respaldo de WhatsApp. Usa el mismo router de comandos. Lee facturas pegadas (también si llegan en una sola línea) o en foto (cámara, galería, pegar o arrastrar) |
| `/panel` | Panel de demo: simular un gasto o un ingreso, adelantar el reloj, reiniciar, bitácora y prueba de facturas |
| `/metas` | Metas y sobres de Francisco, cada una en su moneda, con "a tu ritmo de los últimos 30 días llegas en N meses" y para crear metas |
| `/historial` | Bitácora completa de propuestas y operaciones (filtros y CSV) y el historial de pagos de la demo, leído de Supabase (D26) |
| `/resumen` | Resumen del año como `Resumen.xlsx`: indicadores, gasto por mes, semana y categoría, ingresos por fuente y presupuesto, con descarga en Excel y PDF |
| `/aprobar/[ref]` | Pantalla que imita la aprobación de Belo: detalle, comparador pesos o dólares y código de 6 dígitos |
| `/reglas` | Tus reglas: qué revisa el agente, qué propone, qué siempre pregunta y qué nunca hace, con los números de Francisco. Francisco puede cambiar colchón, reparto, alerta del dólar y topes (se guardan en su demo; Reiniciar los vuelve al inicio). Mientras escribe ve qué le propondría el agente con su próximo pago, si un tope lo frenaría y en cuántos meses llega a su meta. Cada cambio queda en "Tus últimos cambios" y el último se puede deshacer |
| `/perfiles` | El mismo día de Francisco (pago de USD 1.800 y dólar a $4.200) con tres perfiles de reglas, sobre el motor real, y cuánto ahorraría cada uno en 3, 6 y 12 meses. Ver no cambia nada; "Usar este perfil" copia sus números a las reglas |
| `/api/whatsapp-meta` | Webhook de la WhatsApp Cloud API de Meta (el que se usa en la demo), con la firma `X-Hub-Signature-256` validada; solo responde al número vinculado de Francisco |
| `/api/whatsapp` | Webhook de Twilio (sandbox de WhatsApp, respaldo), con la firma validada |
| `/api/chat` | API del chat web. `DELETE` vacía la conversación (botón de la papelera, D33). Máximo 20 mensajes por minuto por navegador, para cuidar la cuota de la IA. Un mensaje va hasta 500 caracteres; una factura pegada de varias líneas, hasta 4.000 |
| `/api/chat/foto` | Foto de una factura desde el chat web (JPEG, PNG, WebP o HEIC, hasta 4 MB). La lee Gemini y pasa por los mismos guardianes que una factura escrita |
| `/api/historial`, `/api/historial/pagos` | CSV de la bitácora y CSV del historial de pagos |
| `/api/resumen/excel`, `/api/resumen/pdf` | Descargas del resumen del año |
| `/api/belo-mcp` | El Belo simulado como servidor MCP (Streamable HTTP), con las herramientas de Belo. Pide token si `BELO_MCP_TOKEN` está definido (comparado en tiempo constante) |
| `/privacidad` | Política de privacidad de la prueba (Ley 1581). "Descargar mis datos" y "Borrar mis datos" solo aparecen con un Francisco por navegador (`DEMO_PER_SESSION=1`); con D29 la página explica que la conversación es común |
| `/api/mis-datos` | Descarga en JSON de lo que la demo guarda de tu sesión (sin códigos de aprobación). No responde en modo grabación |
| `/api/salud` | Diagnóstico: si la base de datos responde, si la IA y WhatsApp están configurados y qué versión está desplegada. Nunca muestra llaves |

Comandos para revisar el código:

```bash
npm run check   # lint + tipos + pruebas (Vitest)
npm run build
```

Una GitHub Action corre la compilación y las pruebas en cada push a `main`.

### Conectar Supabase en local

Sin llaves todo vive en la memoria del proceso. Para guardar en Supabase como en Vercel, llena en `.env.local`
`SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` (Supabase → Project Settings → API). Así todos comparten el mismo
Francisco, como en Vercel (D29); con `DEMO_PER_SESSION=1` cada navegador tiene el suyo.
`/api/salud` debe decir `"baseDeDatos":"ok"`.

### Base de datos (Supabase)

Las migraciones están en `src/lib/db/migrations/` y se corren en orden en el editor SQL de Supabase:

| Migración | Qué crea |
|---|---|
| `001_init.sql` | Tablas base del modelo (usuarios, reglas, sobres, propuestas, operaciones, mensajes) |
| `002_demo_state.sql` | `demo_state`: el estado completo de cada demo en JSON, con versión para no pisarse (D11) |
| `003_demo_state_por_sesion.sql` | Una fila por navegador (`s:<uuid>`), además de la fila `francisco` de WhatsApp (D16) |
| `004`, `005`, `006` | Reglas del reparto del pago, alerta del dólar y recordatorios de pago (D15) |
| `007_historial_pagos.sql` | `movimientos` (historial de pagos), `operaciones_agente` (bitácora) y `metas`, por demo (D26) |

`demo_state` sigue siendo la fuente de verdad de cada demo. Cada vez que se guarda, las tablas de la 007 se
ponen al día, y de ahí leen `/resumen` y `/historial`. El historial de ejemplo de 2026 se siembra una sola vez
por demo, con `origen = 'ejemplo'`.

### Variables de entorno

Todas están en [.env.example](.env.example). Ninguna es obligatoria para correr en local.

| Variable | Para qué |
|---|---|
| `BELO_MODE` | `mock` (por defecto): la app llama al Belo simulado directo. `mcp`: lo usa por MCP con las herramientas de Belo (D14) |
| `BELO_MCP_TOKEN` | Si está definido, `/api/belo-mcp` exige `Authorization: Bearer <token>` |
| `DEMO_PER_SESSION` | `1`: cada navegador tiene su propio Francisco (D16). En producción está apagado desde D29: todos comparten el mismo Francisco. Necesita la migración `003`. Sin Supabase (local) ya está activo |
| `LLM_PROVIDER`, `GEMINI_API_KEY` | IA (Gemini) para interpretar frases libres. `none` usa regex y plantillas fijas. Groq queda pendiente |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Base de datos (solo en el servidor). Sin ellas, todo queda en memoria |
| `WHATSAPP_PROVIDER` | `meta`: los avisos del agente salen por la WhatsApp Cloud API de Meta (lo que usa la demo). Sin valor: Twilio |
| `META_WA_TOKEN`, `META_WA_PHONE_NUMBER_ID`, `META_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN` | WhatsApp Cloud API de Meta: token de un usuario del sistema, id del número, secreto de la app (firma del webhook) y token de verificación |
| `TWILIO_*`, `FRANCISCO_PHONE` | Sandbox de WhatsApp de Twilio (respaldo) y el número vinculado de Francisco (el único que da órdenes) |
| `FRANCISCO_EMAIL`, `APPROVAL_EMAIL_TO`, `APPROVAL_MAIL_URL` | Correo de Francisco y envío del código de aprobación por correo. Sin ellos, `/aprobar` muestra el código como "correo simulado" |
| `CORREO_WEBHOOK_SECRET` | Firma de `/api/correo`, la entrada de facturas por correo |

## Arquitectura

Es una sola app Next.js 15 (App Router y TypeScript), desplegada en Vercel, con Postgres de Supabase.
Cada servicio es una carpeta de `src/lib/` con un dueño. Los tipos compartidos viven en
`src/contratos/` y mandan sobre todo lo demás.

```mermaid
flowchart LR
  WA[WhatsApp - Meta Cloud API] --> Canales
  Web[Chat web] --> Canales
  Canales[channels] --> Agente[agent: router, intérprete, explicador]
  Agente --> Motor[engine: reglas y montos]
  Vigia[watcher: reloj simulado] --> Motor
  Motor --> Orq[orchestrator: propuesta, aprobación, estados]
  Orq --> Belo[BeloClient: mock o MCP]
  Panel[panel de demo] --> Vigia
  Panel --> Belo
```

| Carpeta | Responsabilidad |
|---|---|
| `src/contratos/` | Tipos compartidos: regla, propuesta, operación, explicación, mensaje |
| `src/lib/belo/` | Interfaz `BeloClient` y `BeloMock`, con las formas de respuesta del MCP de Belo |
| `src/lib/watcher/` | Vigía: detecta gasto, ingreso e inactividad con un reloj simulado |
| `src/lib/engine/` | Reglas y cálculo de montos. Funciones puras con `decimal.js` |
| `src/lib/orchestrator/` | Propuesta, preview, aprobación con código y estados. El único módulo que mueve plata |
| `src/lib/channels/` | WhatsApp (Meta Cloud API, con Twilio de respaldo) y chat web, con validación de firma |
| `src/lib/agent/` | Router de comandos, intérprete con IA y redacción de respuestas |
| `src/app/panel/` | Panel de demo |
| `src/lib/db/` | Supabase: estado de la demo por sesión (`demo-state.ts`), historial de pagos (`history-store.ts`) y migraciones |
| `src/lib/dashboard/` | Resumen del año: categorías, cuentas por mes y semana, sincronización con Supabase y descargas en Excel y PDF |
| `src/lib/invoices/` | Lectura de cuentas de cobro (reglas fijas e IA validada) y alertas: sube más de 20%, otro belotag o varios |

Decisiones de diseño que importan:

- **La IA nunca toca la plata.** Solo interpreta lo que escribe Francisco; las respuestas salen de plantillas. Todo
  lo que devuelve se valida con Zod y, si no cumple el esquema, se descarta.
- **Belo está detrás de una sola interfaz.** La demo usa un Belo simulado con datos ficticios, expuesto
  como servidor MCP con los mismos nombres de herramientas que el MCP de Belo (`belo_get_balances`,
  `belo_preview_transfer`, `belo_confirm_transfer`…). Con `BELO_MODE=mcp` la app lo usa por MCP; pasar a Belo
  real es cambiar el transporte y el token (D14). Lo que sabemos del MCP está en [docs/belo-mcp.md](docs/belo-mcp.md).
- **Montos como texto decimal** (`"450000.00"`), nunca como número de punto flotante.

El porqué de cada decisión está en [docs/DECISIONES.md](docs/DECISIONES.md).

## El reto

Construir un agente de IA que paga, ahorra o invierte por la persona, con reglas claras, aprobación
humana y una explicación simple de cada movimiento. Puede usar el MCP o la API de Belo, o datos
simulados que imiten sus productos. No se permiten agentes sin límites ni aprobación, ni datos
reales de usuarios. Todos los datos de este repositorio son ficticios.

| Criterio | Peso | Pregunta del jurado |
|---|---|---|
| Impacto en el reto | 30% | ¿Resuelve el problema real que planteó Belo? |
| Innovación | 20% | ¿Va más allá de lo obvio y usa la IA con intención? |
| Viabilidad técnica | 20% | ¿Funciona de punta a punta? |
| Viabilidad de implementación | 20% | ¿Belo podría llevarlo a producto o probarlo pronto? |
| Presentación | 10% | ¿Se entiende el problema, la solución y para quién es? |

Entrega en HackRadar el domingo 29 de noviembre (aplazada a las 5:00 p.m.), con el repositorio, el
pitch y la demo. El guion del video está en [docs/GUION.md](docs/GUION.md) (2 minutos).

## Hoja de ruta

- **Belo real:** conectar a Belita con cuentas reales por el MCP de Belo (OAuth con PKCE ya probado;
  ver `docs/belo-mcp.md`). Hicimos una transferencia real por belotag con la aprobación por código.
- **Piloto:** probarla con usuarios de Belo que cobran en dólares (remotos, freelancers, creadores).
- **Más momentos:** facturas por correo y foto (ya en la demo), pagos fijos y metas con fecha.
- **Número propio de WhatsApp** verificado por Meta, para abrirlo a más personas.

## Licencia

Sin licencia. El código es público para que el jurado lo pueda revisar, pero no se da permiso de usarlo, copiarlo
ni distribuirlo: todos los derechos quedan con el equipo.

## Contacto

Abre un issue en este repositorio. Para pedir que se borre un dato de la demo, ver
[/privacidad](https://banca-agentica-sandy.vercel.app/privacidad).

## Agradecimientos

A Belo por el reto y su MCP, y a 30X por el hackathon y la mentoría de pitch.

## Equipo

| Persona | Rol |
|---|---|
| Mateo | P1 Plataforma y Belo · Product Owner |
| Wilson | P3 Conversación (WhatsApp, chat y agente) |
| Jose | P2 Motor y orquestador (reglas, montos y aprobación) |
| Juan Felipe | P4 Panel y pitch · Scrum Master |
| Daniel | P5 Resumen e historial (resumen del año, historial de pagos en Supabase y datos de ejemplo) |

Cómo trabajamos: [CONTRIBUTING.md](CONTRIBUTING.md). Alcance y cronograma:
[docs/DOCUMENTO-MAESTRO.md](docs/DOCUMENTO-MAESTRO.md). Backlog: [docs/BACKLOG.md](docs/BACKLOG.md).
