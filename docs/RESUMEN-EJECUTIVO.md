# Resumen ejecutivo · Banca agéntica (equipo Piedra-hito)

Hackathon 30X, reto **Banca agéntica** de Belo. Corte: sábado 28 nov, 5:45 p.m. (commit `b33e02e`).
Demo: https://banca-agentica-sandy.vercel.app · Repo: https://github.com/MateoJara/banca-agentica

## 1. El proyecto en cinco líneas

1. **Qué es.** Belita, una agente que le propone a Francisco (diseñador en Bogotá, trabaja remoto y le
   pagan en dólares) qué hacer con cada pago desde WhatsApp (y un chat web idéntico como respaldo), sobre
   los productos de Belo. Personaje y narrativa vigentes: D15 y D27.
2. **Cómo decide.** Francisco fija reglas (saldo ocioso sobre un colchón, redondeo, quincena, topes). Un
   motor determinista con decimales exactos calcula los montos; la IA solo entiende frases; las respuestas salen de plantillas.
3. **Control humano.** Nada se mueve sin que Francisco responda "1" y apruebe en Belo con link y código.
   Las propuestas vencen a los 15 minutos y no se pueden duplicar.
4. **Transparencia.** Cada propuesta trae la regla, los datos, la cuenta (`1.371.400 - 300.000 =
   1.071.400 × 50% = 535.700`) y el saldo final; "por qué" la repite cuando él quiera.
5. **Viabilidad.** Belo vive detrás de una sola interfaz (`BeloClient`): la demo usa un simulador con
   las mismas formas que el MCP de Belo, y pasar a producción es cambiar `BELO_MODE`.

**Para quién.** Colombianos que cobran en dólares en Belo (remotos, freelancers, creadores), viven en
WhatsApp y cada mes tienen que decidir cuánto cambiar, cuánto guardar para impuestos y qué pagar; casi
todos terminan cambiando todo de una vez.

## 2. Estado actual

| Área | Estado |
|---|---|
| Flujo central (saldo ocioso → "1" → aprobación → resultado → meta) | Funciona en local y en Vercel |
| Chat web, "saldo", "metas", "¿me alcanza?", "por qué", "mándale", "divide" | Funciona |
| Reglas: saldo ocioso, redondeo, quincena, topes, metas, comparador COLt vs USDT | Funcionan (con pruebas) |
| Estado compartido entre instancias de Vercel (Supabase, D11) | Funciona |
| Panel de demo, bitácora y facturas con alertas | Funcionan en `/panel` |
| WhatsApp real (Twilio sandbox) | Configurado en Vercel (`/api/salud`: `whatsapp: twilio`); falta probarlo en el teléfono antes de grabar |
| IA (Gemini) en producción | Configurada en Vercel (`/api/salud`: `ia: configurada`). Sin ella se usan reglas y plantillas |
| Clip real con Belo (H-04) | Preparado en `docs/CLIP-BELO.md`; lo graba Mateo |
| Facturas en el chat | Funcionan: pegadas (también en una sola línea) y por foto (D22) |
| Resumen del año y descargas | `/resumen` con Excel y PDF (D23) |
| Historial de pagos en Supabase | Tablas `movimientos`, `operaciones_agente` y `metas` (migración 007, D26) |
| Pruebas | 111 archivos, 1.197 pruebas en verde; CI en cada push a `main` |

## 3. Cómo está armado

Una sola app **Next.js 15** (TypeScript) en **Vercel**, con **Supabase** para el estado de la demo.
Cada carpeta de `src/lib/` es un servicio con un dueño. Los tipos compartidos viven en `src/contratos/`.

```
WhatsApp (Twilio) ─┐
Chat web ──────────┼─> channels ─> agent (router, intérprete IA, explicador, notificador)
                   │                    │
Panel de demo ─> watcher (vigía + reloj simulado) ─> engine (reglas y montos) ─> orchestrator
                                                                                  │
                                    /aprobar (pantalla tipo Belo) ─> BeloClient (mock o MCP)
```

Reglas de diseño: la IA nunca toca la plata; todo monto es texto decimal (`"450000.00"`); toda entrada
pasa por Zod; el texto de terceros (facturas) solo llena campos; el código de aprobación nunca se
escribe en el chat.

## 4. Resumen de los archivos

### Raíz y configuración

| Archivo | Para qué sirve |
|---|---|
| `README.md` | Presentación para el jurado: qué hace, cómo correrlo, rutas, variables, arquitectura y equipo |
| `CONTRIBUTING.md` | Cómo trabaja el equipo: todo directo a `main`, `git revert` para deshacer, un dueño por carpeta |
| `.env.example` | Variables de entorno (Belo, IA, Supabase, Twilio). Sin llaves la app corre con Belo simulado |
| `package.json` | Scripts `dev`, `build`, `test`, `check` (lint + tipos + pruebas) y `seed` |
| `.github/workflows/ci.yml` | Compila y corre las pruebas en cada push |
| `.github/ISSUE_TEMPLATE/tarea.md` | Plantilla de issues entre módulos |
| `.claude/settings.json`, `.claude/launch.json` | Plugins del equipo para Claude Code y el servidor de desarrollo |
| `scripts/seed.ts` | Carga los datos ficticios de Francisco en Supabase (`npm run seed`) |
| `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `postcss.config.mjs`, `vitest.config.mts` | Configuración de Next, TypeScript, lint, estilos y pruebas |

### Documentos (`docs/`)

| Archivo | Para qué sirve |
|---|---|
| `DOCUMENTO-MAESTRO.md` | Fuente de verdad: visión, alcance, historias con criterios, arquitectura, sprints y riesgos |
| `BACKLOG.md` | Estado vivo de las 27 historias (Must, Should, Could) |
| `ESTADO.md` | Qué funciona hoy, qué está bloqueado y quién está en qué (lo lleva P4) |
| `DECISIONES.md` | Registro de decisiones D1 a D13 con su porqué |
| `contratos.md` | Borrador de los tipos compartidos entre módulos |
| `GUION.md` | Guion del video de 3 minutos: reparto, textos, cifras en pantalla y lista de clips |
| `CLIP-BELO.md` | Pasos para grabar la operación real con el MCP de Belo |
| `belo-mcp.md` | Lo que expone el MCP de Belo (herramientas, formas de respuesta, aprobación) |
| `GUIA-CLAUDE.md`, `INSTRUCCIONES-IA.md`, `ARRANQUE-CLAUDE.md` | Cómo trabaja cada Claude del equipo y cómo se coordinan por el repo |
| `RESUMEN-EJECUTIVO.md` | Este documento |

### Pantallas y APIs (`src/app/`)

| Ruta | Archivos | Para qué sirve |
|---|---|---|
| `/` | `page.tsx`, `layout.tsx`, `globals.css` | Inicio para el jurado: qué es, links al chat y al panel, cómo probarlo y saldos |
| `/chat` | `chat/page.tsx` | Chat web de Francisco, la misma conversación que WhatsApp |
| `/panel` | `panel/page.tsx`, `actions.ts`, `demo.ts`, `bitacora.ts`, `InvoiceForm.tsx` | Controles de la demo, lo que detecta el vigía, bitácora, movimientos y prueba de facturas |
| `/aprobar/[ref]` | `aprobar/[ref]/page.tsx`, `actions.ts`, `countdown.tsx` | Pantalla que imita la aprobación de Belo: detalle, comparador, código y cuenta regresiva |
| `/api/chat` | `api/chat/route.ts` | POST: mensaje de Francisco → respuesta. GET: avisos del agente para el chat |
| `/api/whatsapp` | `api/whatsapp/route.ts` | Webhook de Twilio con firma validada; responde con TwiML |

### Módulos (`src/lib/`) y contratos

| Carpeta | Dueño | Qué hace |
|---|---|---|
| `src/contratos/` | P1 | Tipos compartidos: dinero, regla, evento del vigía, propuesta, operación, mensaje, comando |
| `lib/belo/` | P1 | `BeloClient` y `BeloMock`: saldos, movimientos, contactos, cotización, aprobación con código. Tasa fija 1 USDT = 4.000 COLt |
| `lib/watcher/` | P1 | Reloj simulado y vigía: detecta gasto, ingreso, saldo quieto y lote de redondeo |
| `lib/db/` | P1 | Cliente de Supabase, migraciones, datos de Francisco y estado compartido (`withDemoState`) |
| `lib/engine/` | P2 | Reglas puras con Decimal: saldo ocioso, redondeo, quincena, topes, metas, transferencias, rendimiento |
| `lib/orchestrator/` | P2 | Propuesta → preview → aprobación → resultado, máquina de estados, vencimientos y el pipeline del vigía a Francisco |
| `lib/channels/` | P3 | Entrada común de mensajes, adaptador y envío de WhatsApp, validación de la firma de Twilio |
| `lib/agent/` | P3 | Router de comandos, lectura de montos ("280 mil"), intérprete IA, explicador, notificador y conversación |
| `lib/invoices/` | P4 | Lectura de cuentas de cobro (reglas fijas, IA validada) y alertas: sube más de 20%, otro belotag o varios belotags |

### Pruebas

31 archivos `*.test.ts` junto a cada módulo, más `src/e2e/guion.test.ts`, que corre el guion del video
de punta a punta como si cada paso cayera en otra instancia de Vercel.

## 5. Interfaz: elementos, propósito y acciones posibles

Principios que toda la interfaz debe cumplir:

- **Control humano visible.** Ninguna pantalla mueve plata con un clic; mover plata exige "1" y el
  código en la pantalla de aprobación.
- **Transparencia.** Cada monto propuesto se muestra con su regla, su cuenta y el saldo que queda.
- **Un solo Francisco.** No hay login: todas las pantallas muestran el mismo estado compartido.
- **Funciona en celular y en escritorio**, con etiquetas accesibles en campos y botones.
- **Errores en lenguaje simple**, sin detalles técnicos, y siempre diciendo si se movió plata o no.

### 5.1 Inicio (`/`)

| Elemento | Propósito | Acción posible |
|---|---|---|
| Encabezado y descripción | Que el jurado entienda en 10 segundos qué es y para quién | Leer |
| Botón **Chat de Francisco** | Llevar a la conversación | Abrir `/chat` |
| Botón **Panel de demo** | Llevar a los controles de la demo | Abrir `/panel` |
| **Cómo probarlo** (3 pasos) | Guiar una prueba completa sin ayuda | Seguir los links del panel y el chat |
| Saldos de Francisco | Mostrar el estado actual con formato de pesos y USDT | Leer |
| Link a GitHub | Llevar al código y la arquitectura | Abrir el repo |

### 5.2 Chat (`/chat`) y WhatsApp

| Elemento | Propósito | Acción posible |
|---|---|---|
| Historial de mensajes | Mostrar la conversación completa; sobrevive a recargar | Leer, desplazarse |
| Avisos del agente | Recibir propuestas, recordatorios, vencimientos y resultados sin escribir | Leer (llegan solos cada pocos segundos) |
| Campo **Escribe un mensaje** y botón enviar | Hablar con el agente | Escribir y enviar |
| Indicador **Escribiendo…** | Avisar que el agente está respondiendo | Esperar |
| Negritas tipo WhatsApp | Resaltar comandos y montos | Leer |

Lo que Francisco puede escribir (igual en web y en WhatsApp):

| Mensaje | Qué hace |
|---|---|
| `saldo` | Saldo en pesos y en dólares digitales |
| `metas` | Avance de cada meta (por ejemplo, Viaje 31% → 48% tras aprobar) |
| `por qué` | Regla, datos y cuenta de la última propuesta |
| `¿me alcanza para 280 mil?` | Si puede gastar sin tocar su colchón y cuánto le queda |
| `1` / `2` / `3` | Aprobar, dejar para después o rechazar la propuesta pendiente |
| `mándale 50 mil a mamá` | Propone una transferencia por belotag a un contacto |
| `divide 180 mil entre 4, pagó @sofi` | Calcula la parte y propone pagarla |
| `menú` / `ayuda` | Lista de comandos y cómo funciona |
| Frase libre ("dale, hazlo", "deja siempre 300 mil") | Con Gemini activo, el intérprete IA la convierte en un comando. Cambiar el colchón todavía no se puede desde ninguna pantalla |
| Cualquier otra cosa | Responde "No te entendí" con la lista de comandos |

### 5.3 Aprobación tipo Belo (`/aprobar/[ref]`)

| Elemento | Propósito | Acción posible |
|---|---|---|
| Marca "Belo · simulado para la demo" | Dejar claro que imita a Belo y no es Belo | Leer |
| Monto, destino y "te quedarían" | Que Francisco sepa exactamente qué aprueba | Leer |
| Cuenta y estado | Transparencia y seguimiento (esperando, completada, vencida, falló) | Leer |
| Comparador **Pesos o dólares** | Mostrar con honestidad cuánto rendiría en un año en COLt y en USDT (D12) | Leer |
| Campo del **código de 6 dígitos** y botón **Aprobar** | Aprobación humana; el código solo se escribe aquí | Escribir el código y aprobar |
| Cuenta regresiva | Mostrar cuánto falta para que venza (15 min) | Esperar o aprobar antes |
| Correo simulado | Mostrar el código en la demo, como llegaría por correo | Copiar el código |
| Mensajes de error | Código incorrecto, vencida, ya hecha, no encontrada, falló, siempre diciendo que la plata no se movió | Reintentar o volver al chat |
| **Volver al chat** | Cerrar el ciclo | Abrir `/chat` |

### 5.4 Panel de demo (`/panel`)

| Elemento | Propósito | Acción posible |
|---|---|---|
| Hora de la demo | Mostrar el reloj simulado que usan el vigía, el motor y los vencimientos | Leer |
| **Simular movimiento** (gasto o ingreso, monto, descripción) | Crear movimientos falsos que mueven el saldo y disparan el vigía | Simular |
| **Adelantar 1 h / 4 h** | Pasar el tiempo para que salte el saldo ocioso o venzan propuestas | Adelantar |
| **Reiniciar demo** | Volver todo a los datos de Francisco en menos de 3 s (saldos, reloj, propuestas, chat) | Reiniciar |
| Saldos | Ver el efecto de cada acción | Leer |
| **Lo que detectó el vigía** | Mostrar cuándo y por qué salta una regla | Leer |
| **Bitácora** | Revisar cada propuesta con regla, monto, cuenta, vencimiento, estado y referencia de Belo | Leer |
| Movimientos | Historial, con los simulados marcados | Leer |
| **Probar una factura** (ejemplos, texto, Leer factura) | Leer una cuenta de cobro y ver sus alertas sin pagar nada | Pegar o elegir un ejemplo y leer |
| Alertas de factura | Avisar si sube más de 20%, si pide otro belotag o si trae varios | Leer y decidir |
| Mensaje de error | Explicar un monto inválido o un problema al simular | Corregir y repetir |

## 6. Lo que falta para la entrega

| Pendiente | Dueño |
|---|---|
| Variables de Twilio y Gemini en Vercel, y probar WhatsApp en el teléfono | P3 |
| Facturas en el chat (issue #20) | P3 |
| Grabar el clip real con Belo (antes de las 11:30 p.m.) | P1 |
| Rol de Daniel en el video y pasar el guion por `humanizer` | P4 |
| Reiniciar la demo en Vercel antes de grabar y antes de enviar | Quien graba |
| README final y edición del video (domingo 9:00 a.m.), envío a las 10:30 a.m. | P4 |
