# Banca Agéntica · Equipo Piedra-hito

Agente de ahorro cotidiano por WhatsApp sobre Belo. Proyecto del equipo Piedra-hito para el
Hackathon 30X Makers (27 al 29 de noviembre de 2026), reto **Banca agéntica** de Belo.

**Demo:** https://banca-agentica-sandy.vercel.app (chat en `/chat`, panel de demo en `/panel`)

> Estado: en construcción durante el hackathon. Lo que corre hoy está en
> [docs/ESTADO.md](docs/ESTADO.md).

## Qué hace

Laura es diseñadora freelance en Bogotá. Le pagan por belotag, vive en WhatsApp y deja plata quieta
en su cuenta porque ahorrar le exige acordarse, decidir y abrir otra app.

El agente hace esas tareas pequeñas por ella, desde el chat que ya usa:

1. Laura fija sus reglas, por ejemplo: "si llevo 4 horas sin movimiento, aparta la mitad de lo que
   pase de 300 mil".
2. El agente vigila sus movimientos. Cuando una regla se cumple, le escribe una propuesta con el
   monto, la regla que la activó, la cuenta que se hizo y cuánto le queda.
3. Laura responde **1** para aceptar. La operación se aprueba en Belo con link y código, como
   cualquier operación de Belo.
4. Al terminar, recibe en una línea qué se hizo, por qué y con cuánta plata. Con **por qué** puede
   pedir el detalle de cualquier propuesta.

Hoy responde "saldo", "menú", "ayuda", "metas", "¿me alcanza para X?", "por qué" y "1/2/3" (o con
palabras: "sí, adelante", "después", "no, gracias"), lee cuentas de cobro con alertas desde el panel, y
entiende "mándale 50 mil a mamá" y "divide 180 mil entre 4, pagó @sofi". Nada se mueve sin su
aprobación y nada pasa de los topes diario y mensual que ella define.

## Cómo cumple el reto

| Requisito | Cómo lo cumplimos |
|---|---|
| Reglas claras | Cada propuesta sale de una regla de Laura (saldo ocioso, redondeo, quincena) con topes diario y mensual. Los montos los calcula un motor determinista con `decimal.js`, nunca la IA |
| Control humano | Ninguna operación se ejecuta sin "1" y la aprobación con código. Las propuestas vencen a los 15 min y cada operación pasa por una máquina de estados con idempotencia |
| Transparencia | Cada propuesta trae la regla, los datos usados, la cuenta (`1.200.000 - 300.000 = 900.000 × 50% = 450.000`) y el saldo final |

## Cómo correrlo

Necesitas Node.js 22.12 o superior.

```bash
npm ci
cp .env.example .env.local   # sin llaves corre con Belo simulado y sin IA
npm run dev
```

Abre http://localhost:3000.

| Ruta | Qué es |
|---|---|
| `/` | Inicio: qué es, links al chat y al panel, cómo probarlo y los saldos de Laura |
| `/chat` | Chat web, el respaldo de WhatsApp. Usa el mismo router de comandos |
| `/panel` | Panel de demo: simular un gasto o un ingreso, adelantar el reloj, reiniciar, bitácora y prueba de facturas |
| `/aprobar/[ref]` | Pantalla que imita la aprobación de Belo: detalle, comparador pesos o dólares y código de 6 dígitos |
| `/api/whatsapp` | Webhook de Twilio (sandbox de WhatsApp), con la firma validada |
| `/api/chat` | API del chat web |
| `/api/belo-mcp` | El Belo simulado como servidor MCP (Streamable HTTP), con las herramientas de Belo. Pide token si `BELO_MCP_TOKEN` está definido |

Comandos para revisar el código:

```bash
npm run check   # lint + tipos + pruebas (Vitest)
npm run build
```

Una GitHub Action corre la compilación y las pruebas en cada push a `main`.

### Variables de entorno

Todas están en [.env.example](.env.example). Ninguna es obligatoria para correr en local.

| Variable | Para qué |
|---|---|
| `BELO_MODE` | `mock` (por defecto): la app llama al Belo simulado directo. `mcp`: lo usa por MCP con las herramientas de Belo (D14) |
| `BELO_MCP_TOKEN` | Si está definido, `/api/belo-mcp` exige `Authorization: Bearer <token>` |
| `DEMO_PER_SESSION` | `1`: cada navegador tiene su propia Laura (D16). Necesita la migración `003`. Sin Supabase (local) ya está activo |
| `LLM_PROVIDER`, `GEMINI_API_KEY` | IA (Gemini) para interpretar frases libres. `none` usa regex y plantillas fijas. Groq queda pendiente |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Base de datos (solo en el servidor) |
| `TWILIO_*`, `LAURA_PHONE` | Sandbox de WhatsApp y el número vinculado de Laura |

## Arquitectura

Es una sola app Next.js 15 (App Router y TypeScript), desplegada en Vercel, con Postgres de Supabase.
Cada servicio es una carpeta de `src/lib/` con un dueño. Los tipos compartidos viven en
`src/contratos/` y mandan sobre todo lo demás.

```mermaid
flowchart LR
  WA[WhatsApp - Twilio] --> Canales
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
| `src/lib/channels/` | WhatsApp (Twilio) y chat web, con validación de firma |
| `src/lib/agent/` | Router de comandos, intérprete con IA y redacción de respuestas |
| `src/app/panel/` | Panel de demo |
| `src/lib/invoices/` | Lectura de cuentas de cobro (reglas fijas e IA validada) y alertas: sube más de 20%, otro belotag o varios |

Decisiones de diseño que importan:

- **La IA nunca toca la plata.** Solo interpreta lo que escribe Laura; las respuestas salen de plantillas. Todo
  lo que devuelve se valida con Zod y, si no cumple el esquema, se descarta.
- **Belo está detrás de una sola interfaz.** La demo usa un Belo simulado con datos ficticios, expuesto
  como servidor MCP con los mismos nombres de herramientas que el MCP de Belo (`belo_get_balances`,
  `belo_preview_transfer`, `belo_confirm`…). Con `BELO_MODE=mcp` la app lo usa por MCP; pasar a Belo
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

Entrega en HackRadar el domingo 29 de noviembre antes de las 12:00 p.m., con el repositorio, el
pitch y la demo.

## Equipo

| Persona | Rol |
|---|---|
| Mateo | P1 Plataforma y Belo · Product Owner |
| Wilson | P3 Conversación (WhatsApp, chat y agente) |
| Jose | P2 Motor y orquestador (reglas, montos y aprobación) |
| Juan Felipe | P4 Panel y pitch · Scrum Master |
| Daniel | [por confirmar] |

Cómo trabajamos: [CONTRIBUTING.md](CONTRIBUTING.md). Alcance y cronograma:
[docs/DOCUMENTO-MAESTRO.md](docs/DOCUMENTO-MAESTRO.md). Backlog: [docs/BACKLOG.md](docs/BACKLOG.md).
