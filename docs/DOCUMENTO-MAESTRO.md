# Documento maestro: agente de ahorro cotidiano por WhatsApp

Equipo Piedra-hito · 28 nov 2026 · La versión vigente es este archivo (hubo una copia de trabajo en claude.ai, no pública).

## En 5 líneas

Construimos a Belita, una agente que le propone a Francisco qué hacer con cada pago en dólares desde WhatsApp (cuánto guardar para impuestos, cuánto ahorrar, cuánto cambiar a pesos y qué pagar), con reglas que él fija, aprobación en Belo y una explicación de cada peso. La historia vigente es la de D15 y D27; las secciones 2 a 5 guardan además el alcance original (saldo ocioso), que sigue en el producto. Tenemos de sábado 1:45 p.m. a domingo 10:30 a.m. (envío), con 4 personas, 4 cuentas Claude Pro y un solo repo en `main`. Desde las 3:00 p.m. del sábado siempre hay algo desplegado que corre de punta a punta, y a las 2:00 a.m. se congelan las funciones. Lo que no se negocia es esto: el ahorro por saldo ocioso con aprobación y explicación, por WhatsApp y con el chat web como respaldo. Las facturas son lo primero que se corta si no da el tiempo.

**Cómo usar este documento.** Es la fuente de verdad para decidir alcance, prioridades y reglas. El detalle de cada servicio vivía en un plan de servicios (nota interna del equipo en claude.ai, no pública; lo vigente está en este repositorio), y aquí solo se referencia. En el repo viven el backlog, las instrucciones para el asistente (`docs/INSTRUCCIONES-IA.md`), el estado diario (`docs/ESTADO.md`) y los contratos (`docs/contratos.md`). Si algo choca con `CONTRIBUTING.md`, manda `CONTRIBUTING.md`. Lo marcado **\[SUPUESTO\]** se confirma en el sprint 0.

## 1. Visión y objetivo

**Product Goal.** Que Francisco tome las decisiones de su plata una sola vez (sus reglas) y después solo diga "sí" o "no" desde WhatsApp: el agente propone en el momento justo, él aprueba en Belo y recibe en una línea qué se hizo, por qué y con cuánta plata.

**Problema.** A quien le pagan en dólares le toca decidir cada mes cuánto cambiar a pesos, cuánto guardar para impuestos, cuánto ahorrar y qué pagar primero. Son muchas decisiones en un mal momento, así que casi todos cambian todo de una vez, el día del pago y a la tasa que haya: pierden la protección en dólares, llega la renta sin plata guardada y el ahorro queda para después. Ninguna app lo resuelve, porque todas esperan que la persona abra la app y decida.

**Usuario objetivo.** Francisco es ficticio (D27): tiene 24 años, es diseñador en Bogotá y trabaja remoto para una empresa de afuera, que le paga unos USD 1.800 al mes (USDT) en su Belo. Gasta en pesos (COLt) y vive en WhatsApp. Representa al cliente natural de Belo: colombianos que cobran en dólares (remotos, freelancers, creadores).

**Propuesta de valor.** Belita, la agente, le escribe cuando pasa algo que le importa: cuando le llega el pago, se lo reparte (impuestos y ahorro se quedan en dólares, a pesos pasa solo lo del mes y el resto queda libre); si el dólar sube sobre el promedio del mes, le avisa una vez sin prometer nada; un día antes de un pago fijo, le propone pagarlo; y le responde si le alcanza para algo o le arma un envío por belotag. Todo en el chat que él ya usa, nunca mueve plata sin su aprobación en Belo con el código del correo y siempre explica la regla y la cuenta. Belita es el nombre del agente en el prototipo, no un producto de Belo.

**La historia del pitch.** Un mes de Francisco, de pago a pago, en tres actos: le llega el pago y Belita se lo reparte; el dólar sube y le avisa con honestidad; le escribe como a un amigo ("ando antojado de unos tenis de 280 lucas", "mándale 50 mil a mamá") y la IA conversa mientras las cifras las pone el motor. Cierre: "Francisco decide qué hacer con cada dólar y aprueba cada movimiento en Belo." Tiempos y textos en `docs/GUION.md`.

**Las tres exigencias del reto y cómo las cumplimos.**

| Exigencia de Belo | Cómo la cumple el producto |
| --- | --- |
| Reglas claras | Colchón, % del excedente, redondeo, topes diario y mensual, horario. Viven en la base y las calcula un motor determinista |
| Control humano | El agente solo crea un *preview*. La operación se aprueba con el link y el código de Belo, que vence en 15 min |
| Transparencia | Cada propuesta cita la regla, los datos, el cálculo y el saldo final. El comando "por qué" lo muestra cuando él quiera |

## 2. Alcance del MVP

La demo muestra un día de Francisco por WhatsApp, con el chat web como respaldo idéntico. El alcance completo, con ID y prioridad, está en el backlog (sección 4). Desde D15 el centro de la demo es el pago en dólares (reparto, alerta de tasa y recordatorios de pago); la lista de abajo es el alcance original, que sigue en el producto.

**Entra en la demo (Must).** Son seis piezas:

- Ahorro por saldo ocioso con colchón.
- Redondeo en lote y metas con sobres virtuales.
- Propuesta, aprobación simulada al estilo Belo y explicación.
- Topes diario y mensual.
- Los comandos "saldo", "menú", "1/2/3", "¿me alcanza?" y "por qué".
- WhatsApp por el sandbox de Twilio, chat web y panel de demo (simular gasto o ingreso, adelantar el reloj, reiniciar).

**Si da el tiempo (Should, en este orden).** Primero un clip con una operación real belotag en Belo. Luego la regla de quincena, el intérprete de frases libres con IA y el comparador COLt vs USDT. Después "mandarle a" y dividir la cuenta. Al final, facturas con guardianes de variación y destino.

**No-objetivos (fuera de la demo, aunque estén en el plan de servicios).**

- Mover plata a alcancías, subcuentas o bancos colombianos, porque el MCP no lo permite.
- Botones interactivos, notas de voz y plantillas de Meta.
- Retos, fondo de emergencia, "quién me debe", simulador "¿y si?", tono a gusto, gastos hormiga, resumen semanal automático, celebraciones y conversión previa al pago de facturas.
- Registro de usuarios y login. Hay un solo usuario ficticio y un número vinculado.
- Monitoreo continuo real. Se usa el vigía con el reloj simulado y un botón en el panel.

**Restricciones.**

- Entrega a las 12:00 p.m. del domingo 29 en HackRadar, con el repo público, el video del pitch y la demo. Enviamos a las 10:30 a.m.
- Sin API de Claude ni presupuesto: la IA del producto debe tener un tier gratuito.
- Hay 4 cuentas Claude Pro con límite de uso por ventanas de tiempo.
- El repo es público: los secretos van en `.env` y no se usan datos reales.
- El MCP de Belo responde 403 desde Claude Code en Windows. Solo Mateo lo tiene conectado, por Claude Desktop.
- Belo no tiene eventos en tiempo real. Cada operación se aprueba con un link y un código por correo que vence en 15 min.

**Supuestos.**

- **\[SUPUESTO\]** El sandbox de WhatsApp de Twilio sirve con una cuenta de prueba gratuita. Lo verifica P3 antes de las 3:00 p.m.
- **\[SUPUESTO\]** El tier gratuito de Gemini alcanza para la demo, con Groq como alternativa. Lo verifica P3 en el sprint 0.
- **\[SUPUESTO\]** La conversión de monedas existe en el MCP pero no se ha probado. En el mock sí funciona.
- **\[SUPUESTO\]** Todos tienen cuenta Belo verificada con algo de saldo para un belotag real pequeño.

## 3. Criterios de éxito

Al final debemos poder mostrar, en video y en la URL de Vercel, una operación de punta a punta: la regla, la propuesta, la aprobación, la ejecución y la explicación. Cada criterio se comprueba con algo concreto.

| Criterio (peso) | Qué debe verse | Cómo se comprueba |
| --- | --- | --- |
| Impacto en el reto (30%) | Francisco ahorra sin abrir otra app: regla, propuesta, aprobación en Belo y explicación en lenguaje simple. Los topes impiden pasar el límite | El guion de la demo corre completo por WhatsApp en menos de 3 min. Una prueba e2e del flujo central pasa |
| Innovación (20%) | El agente aprovecha momentos naturales (saldo quieto, redondeo) y conversa en WhatsApp. La IA entiende frases y redacta, mientras las reglas deciden. Las tasas COLt y USDT se muestran lado a lado con honestidad | "¿me alcanza para unos tenis de 280 mil?" y "deja siempre 300 mil" responden bien en vivo |
| Viabilidad técnica (20%) | App desplegada, montos con Decimal, estados explícitos, idempotencia, firma de Twilio validada y Belo detrás de una interfaz | Pruebas unitarias del motor en verde, `npm run lint` limpio y una URL pública que funciona |
| Viabilidad de implementación (20%) | Usa solo lo que el MCP de Belo ya ofrece (preview, aprobación por link, belotag). Hay un clip con una operación belotag real | El clip real se graba antes del congelamiento. En la sección de arquitectura, cada pieza del mock tiene su equivalente en el MCP |
| Presentación (10%) | Video de 3 min o menos: problema, solución, para quién, speech de los integrantes y demos cortas | Dos ensayos cronometrados y la revisión del guion con la rúbrica al lado |

## 4. Épicas e historias

Hay 6 épicas y 27 historias. Las Must suman unas 20 horas (3 de ellas son el video) y las Should unas 10. Entre 4 personas, las Must caben en la tarde y la noche del sábado. El estado vivo de cada historia se lleva en `docs/BACKLOG.md`, y esta tabla es la versión de arranque. Dueños: P1 Plataforma y Belo (Mateo), P2 Motor, P3 Conversación, P4 Panel y pitch (ver sección 9).

| ID | Historia | MoSCoW | Est. | Dueño |
| --- | --- | --- | --- | --- |
| **E1 Plataforma** |  |  |  |  |
| H-01 | Como equipo, quiero el esqueleto Next.js desplegado en Vercel con Supabase, para integrar desde la primera hora | Must | 1 h | P1 |
| H-02 | Como desarrollador, quiero `BeloClient` con versión simulada y los datos de Francisco, para trabajar sin depender del MCP | Must | 1,5 h | P1 |
| H-03 | Como presentador, quiero un vigía con reloj simulado, para que la inactividad de 4 h ocurra en segundos | Must | 1 h | P1 |
| H-04 | Como jurado, quiero ver una operación belotag real aprobada en Belo, para creer que es implementable | Should | 1,5 h | P1 |
| **E2 Ahorro sin esfuerzo** |  |  |  |  |
| H-10 | Como Francisco, quiero que el agente proponga apartar parte del saldo quieto sobre mi colchón, para ahorrar sin acordarme | Must | 1,5 h | P2 |
| H-11 | Como Francisco, quiero que cada gasto se redondee a un sobre y se proponga en un solo lote diario, para ahorrar sin muchos mensajes | Must | 1 h | P2 |
| H-12 | Como Francisco, quiero que al recibir un ingreso me proponga apartar un %, para ahorrar antes de gastar | Should | 1 h | P2 |
| H-13 | Como Francisco, quiero metas con sobres virtuales y su progreso, para saber para qué ahorro | Must | 1 h | P2 |
| H-14 | Como Francisco, quiero ver COLt y USDT lado a lado en cada propuesta, para decidir con tasas honestas | Should | 0,5 h | P2 |
| **E3 Aprobación y transparencia** |  |  |  |  |
| H-20 | Como Francisco, quiero aceptar con "1" y aprobar en una pantalla tipo Belo, para que nada se mueva sin mi OK | Must | 2 h | P2 |
| H-21 | Como Francisco, quiero una explicación corta de cada propuesta y resultado, y el comando "por qué", para entender qué pasó con mi plata | Must | 1 h | P3 |
| H-22 | Como Francisco, quiero que una propuesta sin aprobar venza a los 15 min y me avise a los 10, para no aprobar algo viejo | Should | 0,5 h | P2 |
| H-23 | Como Francisco, quiero topes diario y mensual que el agente no pueda pasar, para tener control | Must | 0,5 h | P2 |
| H-24 | Como Francisco, quiero ver en el panel la bitácora de propuestas y operaciones, para revisar todo | Should | 1 h | P4 |
| **E4 Conversación** |  |  |  |  |
| H-30 | Como Francisco, quiero un chat web con la misma conversación, para usarlo si WhatsApp falla | Must | 1,5 h | P3 |
| H-31 | Como Francisco, quiero hablarle al agente por WhatsApp, para no abrir otra app | Must | 2 h | P3 |
| H-32 | Como Francisco, quiero los comandos "saldo", "menú", "ayuda" y "1/2/3", para operar sin escribir mucho | Must | 1 h | P3 |
| H-33 | Como Francisco, quiero preguntar "¿me alcanza para X?", para decidir un gasto sin hacer cuentas | Must | 1 h | P3 |
| H-34 | Como Francisco, quiero crear reglas con una frase libre ("deja siempre 300 mil"), para configurar sin formularios | Should | 1,5 h | P3 |
| H-35 | Como Francisco, quiero un horario permitido y un modo pausa, para que el agente no me interrumpa | Could | 0,5 h | P3 |
| H-36 | Como Francisco, quiero decir "divide 180 mil entre 4, pagó @sofi" o "mándale 50 mil a mamá", para pagar por belotag con una frase | Should | 1 h | P2 |
| **E5 Facturas** |  |  |  |  |
| H-40 | Como Francisco, quiero reenviar una cuenta de cobro y que el agente lea sus datos, para no digitarlos | Should | 2 h | P4 |
| H-41 | Como Francisco, quiero una alerta si la factura sube más de 20% o pide otro belotag, para no pagar de más ni a quien no es | Should | 1 h | P4 |
| **E6 Demo y entrega** |  |  |  |  |
| H-50 | Como presentador, quiero un panel de demo para simular un gasto o un ingreso, adelantar el reloj y reiniciar, para repetir la demo igual siempre | Must | 1 h | P4 |
| H-51 | Como equipo, quiero un comando que cargue los datos de Francisco, para levantar el proyecto igual en cualquier máquina | Must | 0,5 h | P1 |
| H-52 | Como jurado, quiero un README con qué hace, cómo correrlo y la arquitectura, para evaluar el repo | Must | 0,5 h | P4 |
| H-53 | Como jurado, quiero un video de 3 min o menos, para entender el problema, la solución y para quién es | Must | 3 h | P4 + todos |

## 5. Criterios de aceptación de las Must

Se fijan antes de programar y cada uno es una prueba, automática o manual. Valores por defecto: colchón 300.000 COP, 4 h sin movimiento, 50% del excedente, redondeo a 10.000 COP, tope diario 1.000.000 COP y tope mensual 5.000.000 COP.

**H-02 BeloClient simulado**

```gherkin
Escenario: saldos del mock con la forma de Belo
  Dado el mock cargado con los datos de Francisco
  Cuando se llama getBalances()
  Entonces cada moneda trae available como texto decimal y yield.rate
  Y ningún monto se convierte a number en ningún punto del flujo
```

**H-03 Vigía con reloj simulado**

```gherkin
Escenario: adelantar el reloj dispara el saldo ocioso
  Dado que el último movimiento fue hace 1 h simulada
  Cuando el presentador adelanta el reloj 4 h
  Entonces el vigía emite saldo_ocioso una sola vez
```

**H-10 Saldo ocioso con colchón**

```gherkin
Escenario: propone la mitad del excedente
  Dado un saldo de 1.200.000 COP, un colchón de 300.000 COP y 4 h sin movimiento
  Cuando el motor evalúa las reglas
  Entonces crea una propuesta de 450.000 COP que cita la regla "saldo ocioso"
  Y el saldo que queda después de la propuesta es 750.000 COP

Escenario: no propone si no hay excedente
  Dado un saldo de 280.000 COP y un colchón de 300.000 COP
  Cuando el motor evalúa las reglas
  Entonces no crea ninguna propuesta

Escenario: no duplica propuestas
  Dado una propuesta de saldo ocioso pendiente para hoy
  Cuando el vigía vuelve a emitir saldo_ocioso
  Entonces no se crea una segunda propuesta con la misma llave de idempotencia
```

**H-11 Redondeo en lote**

```gherkin
Escenario: tres gastos y un solo mensaje
  Dado gastos de 23.400, 8.200 y 47.000 COP con redondeo a 10.000
  Cuando llega la hora del lote diario
  Entonces el sobre suma 6.600 + 1.800 + 3.000 = 11.400 COP
  Y se envía una sola propuesta de 11.400 COP

Escenario: gasto exacto no suma
  Dado un gasto de 50.000 COP
  Entonces el redondeo de ese gasto es 0
```

**H-13 Metas con sobres virtuales**

```gherkin
Escenario: progreso de una meta
  Dado la meta Viaje de 3.000.000 COP con 930.000 COP apartados
  Cuando Francisco escribe "metas"
  Entonces ve "Viaje: 31%"
```

**H-20 Propuesta y aprobación**

```gherkin
Escenario: aprobación feliz
  Dado una propuesta en estado proposed
  Cuando Francisco responde "1"
  Entonces se crea un preview, la operación pasa a awaiting_approval y recibe el link de aprobación
  Cuando aprueba con el código en la pantalla tipo Belo
  Entonces la operación pasa a pending y luego a success
  Y recibe el resultado con el saldo final

Escenario: rechazo
  Dado una propuesta en estado proposed
  Cuando Francisco responde "3" (no)
  Entonces la propuesta pasa a rejected y no se llama a Belo

Escenario: código incorrecto
  Dado una operación en awaiting_approval
  Cuando se ingresa un código equivocado
  Entonces la operación sigue en awaiting_approval y la pantalla muestra el error

Escenario: transición inválida
  Dado una operación en success
  Cuando llega una actualización tardía con estado pending
  Entonces el estado sigue en success
```

**H-21 Explicación y "por qué"**

```gherkin
Escenario: explicación con IA caída
  Dado que la IA no responde en 5 s
  Cuando se arma la explicación de una propuesta
  Entonces se usa la plantilla fija con regla, monto, tasas y saldo final

Escenario: por qué
  Dado la última propuesta de saldo ocioso
  Cuando Francisco escribe "por qué"
  Entonces ve la regla, los datos (saldo, colchón, horas) y el cálculo
```

**H-23 Topes**

```gherkin
Escenario: propuesta que supera el tope diario
  Dado que hoy se movieron 800.000 COP y el tope diario es 1.000.000 COP
  Cuando el motor calcula una propuesta de 450.000 COP
  Entonces la propuesta se recorta a 200.000 COP y la explicación lo dice
  Y si el disponible es 0 no se crea ninguna propuesta
```

**H-30 y H-31 Canales**

```gherkin
Escenario: mismo flujo en web y WhatsApp
  Dado el mismo estado de Francisco
  Cuando escribe "saldo" por el chat web o por WhatsApp
  Entonces recibe el mismo texto

Escenario: firma inválida
  Dado una petición al webhook sin una X-Twilio-Signature válida
  Entonces se responde 403 y no se procesa

Escenario: número no vinculado
  Dado un mensaje desde un número distinto al de Francisco
  Entonces se responde que el número no está vinculado y no se ejecuta nada
```

**H-32 y H-33 Comandos**

```gherkin
Escenario: me alcanza
  Dado un saldo de 1.450.000 COP y un colchón de 300.000 COP
  Cuando Francisco escribe "¿me alcanza para unos tenis de 280 mil?"
  Entonces responde "Sí" y que quedan 870.000 COP sobre el colchón

Escenario: no alcanza
  Cuando pregunta por 1.300.000 COP
  Entonces responde "No" y cuánto le faltaría para no tocar el colchón

Escenario: mensaje no entendido
  Cuando escribe "asdf"
  Entonces recibe la lista corta de comandos
```

**H-50 Panel de demo**

```gherkin
Escenario: reinicio limpio
  Dado cualquier estado después de una demo
  Cuando el presentador pulsa Reiniciar
  Entonces saldos, sobres, propuestas y reloj vuelven a los datos de Francisco en menos de 3 s
```

## 6. Arquitectura mínima

Es una sola app Next.js (TypeScript) desplegada en Vercel, con Postgres de Supabase como base. No hay microservicios: los 8 servicios del plan son carpetas dentro de `src/lib/`. Solo el orquestador mueve dinero, y solo a través de `BeloClient`. La IA nunca tiene herramientas de dinero.

**Stack.** Next.js 15 con App Router y TypeScript, en Vercel (cuenta de Mateo). Supabase Postgres, accedido solo desde el servidor. Usamos `decimal.js` para la plata y Zod para validar. La IA es Gemini Flash en su tier gratuito, a través de una interfaz `LlmClient` con Groq como alternativa y plantillas fijas como respaldo. WhatsApp va por el SDK de Twilio en modo sandbox. Las pruebas usan Vitest (y Playwright solo para el flujo de la demo), con ESLint y Prettier. Supabase vale la pena porque en Vercel un SQLite local no persiste entre invocaciones.

### Contexto

```mermaid
flowchart LR
  Francisco((Francisco)) -- WhatsApp --> Twilio[Twilio sandbox]
  Francisco -- navegador --> App
  Twilio -- webhook firmado --> App[App Next.js en Vercel]
  App -- API REST --> Twilio
  App -- SQL --> DB[(Supabase Postgres)]
  App -- texto, sin dinero --> IA[Gemini gratis / Groq / plantillas]
  App -- BeloClient --> Mock[Belo simulado]
  App -. opcional, lectura y preview .-> Belo[MCP de Belo]
  Francisco -- link + código por correo --> Belo
```

### Componentes

```mermaid
flowchart TB
  subgraph Canales[Canales - P3]
    WA[api/whatsapp] --> Router
    Web[api/chat + página de chat] --> Router
  end
  Router[agent: router de comandos] --> Interp[agent: intérprete IA + regex]
  Router --> Motor
  Vigia[watcher: vigía + reloj simulado - P1] --> Motor[engine: motor de reglas - P2]
  Motor --> Orq[orchestrator: estados, topes, idempotencia - P2]
  Orq --> BeloC[belo: BeloClient - P1]
  BeloC --> MockB[BeloMock]
  BeloC -.-> McpB[BeloMcp]
  Orq --> Expl[agent: explicador + notificador - P3]
  Expl --> Router
  Panel[app/panel: reglas, metas, bitácora, demo - P4] --> Motor
  Panel --> Vigia
  Fact[invoices: facturas - P4] --> Orq
  Aprobar[app/aprobar: pantalla tipo Belo - P2] --> Orq
```

### Módulos y dueños

| Carpeta | Responsabilidad | Dueño |
| --- | --- | --- |
| `src/lib/belo/` | Interfaz `BeloClient`, `BeloMock` (estado en Supabase) y `BeloMcp` (opcional) | P1 |
| `src/lib/watcher/` | Reloj simulado, detección de gasto, ingreso e inactividad | P1 |
| `src/lib/db/` | Cliente Supabase, migraciones SQL y seed de Francisco | P1 |
| `src/lib/engine/` | Reglas, cálculo con Decimal, sobres, metas y topes. Son funciones puras | P2 |
| `src/lib/orchestrator/` | Propuesta a preview a operación, máquina de estados, vencimiento e idempotencia | P2 |
| `src/app/aprobar/` | Pantalla de aprobación que imita a Belo (link + código) para el mock | P2 |
| `src/lib/channels/` | Interfaz `Channel`, adaptadores web y WhatsApp, validación de firma | P3 |
| `src/lib/agent/` | Router de comandos, intérprete (`LlmClient`), explicador y notificador | P3 |
| `src/app/panel/` | Panel: estado, reglas, metas, bitácora y controles de demo | P4 |
| `src/lib/invoices/` | Extracción y guardianes de facturas | P4 |
| `src/contratos/` | Tipos compartidos: Regla, Propuesta, Operación, Explicación, MensajeEntrante | P1 Mateo, integrador y dueño de contratos (se acuerda en el sprint 0) |

**Cómo se comunican.** Por llamadas de función con los tipos de `src/contratos/`, que mandan sobre todo lo demás (borrador inicial en `docs/contratos.md`). El webhook de Twilio responde con TwiML en la misma petición cuando la respuesta es inmediata (comandos). Si interviene la IA, responde vacío y envía la respuesta por la API REST dentro de `after()`. Los mensajes proactivos salen por la API REST. En Vercel Hobby no hay cron por minutos, así que el vigía se ejecuta cuando entra un mensaje y cuando se pulsa un botón en el panel.

### Modelo de datos

```mermaid
erDiagram
  USER ||--o{ RULE : define
  USER ||--o{ ENVELOPE : tiene
  USER ||--o{ PROPOSAL : recibe
  PROPOSAL ||--o| OPERATION : genera
  USER ||--o{ LOG_ENTRY : bitacora
  USER ||--o{ MESSAGE : conversa
  USER ||--|| MOCK_BELO_STATE : simula
  USER {
    uuid id
    text name
    text phone
    jsonb prefs
    timestamptz sim_now
  }
  RULE {
    uuid id
    text type
    jsonb params
    bool active
  }
  ENVELOPE {
    uuid id
    text name
    text kind
    numeric target
    numeric balance
    text currency
  }
  PROPOSAL {
    uuid id
    text rule_type
    numeric amount
    text currency
    text idem_key
    text status
    jsonb inputs
    text explanation
    timestamptz expires_at
  }
  OPERATION {
    uuid id
    text kind
    text belo_ref
    text approval_url
    text status
  }
  LOG_ENTRY {
    uuid id
    text kind
    jsonb payload
    timestamptz at
  }
  MESSAGE {
    uuid id
    text channel
    text direction
    text body
    timestamptz at
  }
  MOCK_BELO_STATE {
    uuid user_id
    jsonb balances
    jsonb transactions
    jsonb contacts
  }
```

Los montos se guardan como `numeric` y viajan como texto decimal. `idem_key` es única y se forma con usuario + tipo de regla + periodo. Estados de la operación: `proposed`, `awaiting_approval`, `pending`, `success`, `failed`, `expired`, `rejected` y `blocked`. Solo se permiten transiciones hacia adelante.

### Integraciones y plan B

| Integración | Plan A | Si falla | Señal para cambiar |
| --- | --- | --- | --- |
| Belo | `BeloMock` en toda la demo. El clip real se graba aparte | Clip real hecho por Mateo con Claude Desktop y el MCP, ejecutando la propuesta que generó la app | El servidor no logra OAuth con el MCP en 45 min |
| Twilio WhatsApp | Sandbox con webhook en Vercel | Chat web con la misma interfaz `Channel` | El webhook no responde a las 9:00 p.m. o el sandbox falla en vivo |
| IA (Gemini gratis) | Intérprete y explicador con un timeout de 5 s | Groq (cambiar la variable `LLM_PROVIDER`). Si también falla, regex y plantillas fijas | Error 429 o timeouts repetidos |
| Supabase | Proyecto de Mateo | Estado en memoria del servidor (se pierde al reiniciar, pero sirve para grabar) | Caída o límite del plan gratis |
| Vercel | Despliegue continuo desde `main` | `npm run dev` + un túnel solo para grabar el video | Build roto cerca de la entrega: hacer `git revert` del último commit |

**Del mock al MCP real.** `getBalances` corresponde a `belo_get_balances`, `listTransactions` a `belo_list_transactions` y `listContacts` a `belo_list_contacts`. `previewTransfer` corresponde a `belo_preview_transfer` con red BELOTAG, y `getTransaction` consulta el estado después de la aprobación. El mock imita las mismas formas de respuesta de `docs/belo-mcp.md`.

## 7. Diseño, seguridad y requisitos no funcionales

**Principios (pragmatismo antes que purismo).**

- **Inversión de dependencias, donde de verdad paga.** El orquestador depende de la interfaz `BeloClient`, no del mock ni del MCP. Igual el router depende de `Channel` y el intérprete de `LlmClient`. Cambiar de mock a Belo real, de WhatsApp a web o de Gemini a Groq es cambiar una variable de entorno.

```ts
export interface BeloClient {
  getBalances(userId: string): Promise<Balance[]>;          // montos como string decimal
  listTransactions(userId: string, since?: string): Promise<Tx[]>;
  previewTransfer(input: TransferInput): Promise<Preview>;   // devuelve approvalUrl y expiresAt
  getTransaction(ref: string): Promise<Tx>;
}
export const belo: BeloClient = process.env.BELO_MODE === 'mcp' ? new BeloMcp() : new BeloMock();
```

- **Responsabilidad única.** El motor (`engine/`) son funciones puras: reciben estado y reglas y devuelven propuestas. No tocan la base ni la red, así que se prueban sin mocks.
- **KISS y YAGNI.** Un monolito, sin colas, sin login, sin microservicios y sin abstracciones "por si acaso". Las interfaces son solo tres: `BeloClient`, `Channel` y `LlmClient`.
- **DRY.** Los tipos viven una sola vez en `src/contratos/`. Los textos de las respuestas viven en `agent/templates.ts`. La web y WhatsApp usan el mismo router.
- **Convenciones.** Código y nombres en inglés, comentarios y textos de usuario en español. Archivos en `kebab-case`. Nada de `number` para dinero, siempre `Decimal` o un string decimal. Funciones pequeñas y sin `any`.

**Seguridad básica.**

- Los secretos (`SUPABASE_SERVICE_ROLE_KEY`, `TWILIO_AUTH_TOKEN`, `GEMINI_API_KEY`, `GROQ_API_KEY`) van en `.env.local` y en Vercel, nunca en el repo. Se versiona `.env.example` sin valores.
- La llave de servicio de Supabase solo se usa en el servidor. Las tablas quedan con RLS activado y sin acceso anónimo.
- El webhook valida `X-Twilio-Signature`. Solo el número vinculado de Francisco puede dar órdenes.
- Toda entrada (mensaje, frase interpretada, factura, formulario del panel) pasa por un esquema Zod. Lo que devuelve la IA también se valida, y si no cumple el esquema se descarta.
- El texto de terceros (facturas) solo llena campos. Las instrucciones dentro de una factura se ignoran.
- El bot nunca pide ni recibe el código de Belo. El código solo se escribe en Belo o en la pantalla que lo imita.
- Los topes y la idempotencia se validan en el orquestador (servidor), no en la pantalla.
- Solo se usan datos ficticios. Antes de la entrega corremos `security-review`.

**Requisitos no funcionales que importan para la demo.**

| Requisito | Meta | Cómo se comprueba |
| --- | --- | --- |
| Respuesta percibida en WhatsApp | Un comando responde en menos de 3 s. Con IA, en menos de 8 s | Cronometrar 5 mensajes en el ensayo |
| Exactitud de montos | Cero diferencias de centavos | Pruebas del motor con los casos Gherkin |
| Repetibilidad de la demo | El reinicio deja el mismo estado siempre | Correr el guion dos veces seguidas |
| Claridad | Cada mensaje cabe en la pantalla del teléfono (6 líneas o menos) y dice monto, regla y saldo final | Revisión del guion |
| Accesibilidad web | Contraste AA, foco visible y botones con texto | `web-design-guidelines` y una revisión manual con teclado |
| Resiliencia | Si cae la IA o Twilio, el flujo sigue | Probar con `LLM_PROVIDER=none` y desde el chat web |

## 8. Decisiones clave

Este es el registro para explicarle cada decisión al jurado. Las decisiones nuevas van a `docs/DECISIONES.md` con fecha y hora. Una decisión reemplazada se marca, no se borra.

| # | Contexto | Decisión | Alternativa descartada |
| --- | --- | --- | --- |
| D1 | Tres ideas evaluadas el 28 nov | Ampliar la Idea 1 (ahorro cotidiano) con WhatsApp y facturas como apoyo | PayBelo solo: más riesgo y menos impacto cotidiano |
| D2 | 20 h y el usuario prioriza WhatsApp | WhatsApp es Must y las facturas son Should, lo primero que se corta | Facturas como Must |
| D3 | El MCP da 403 desde Claude Code, no tiene eventos y la aprobación llega por correo | `BeloMock` por defecto. La operación real belotag va en un clip aparte | Demo en vivo contra Belo real: depende del correo y de la red |
| D4 | No hay API de Claude con crédito | Gemini Flash en tier gratuito detrás de `LlmClient`, con Groq y plantillas como respaldo | Pagar la API, o un modelo local (no corre en Vercel) |
| D5 | La IA no debe decidir sobre dinero | La IA solo interpreta y redacta. Un motor determinista con Decimal calcula los montos | Un agente con herramientas de transferencia |
| D6 | El MCP no mueve plata a alcancías | Sobres y metas virtuales sobre el saldo. Ahorrar es convertir a USDT o quedarse en COLt, que ya rinde | Usar alcancías reales |
| D7 | Vercel no persiste archivos locales y Mateo ya tiene cuentas | Vercel + Supabase Postgres | SQLite o JSON local |
| D8 | Hay 4 personas en el mismo repo | Un monolito modular con un dueño por carpeta y directo a `main` (regla del equipo) | Microservicios, o ramas con PR |
| D9 | Vercel Hobby no tiene cron por minuto | El vigía corre al recibir un mensaje y desde el panel, con reloj simulado | Cron externo |
| D10 | El sandbox exige la ventana de 24 h | En la demo, Francisco escribe primero. Lo que queda fuera de la ventana espera en el panel | Plantillas aprobadas de Meta |

## 9. Equipo, proceso y calidad

**Roles.** Cada persona tiene una cuenta Claude Pro y es dueña de sus carpetas. Para tocar la carpeta de otro, se avisa primero en el chat.

| Rol | Quién | Carpetas | Además |
| --- | --- | --- | --- |
| P1 Plataforma y Belo | Mateo | `lib/belo`, `lib/watcher`, `lib/db`, configuración | Product Owner: decide el alcance y la línea de corte. Dueño de Vercel, Supabase y el MCP. Graba el clip real |
| P2 Motor y orquestador | \[SUPUESTO\] por asignar | `lib/engine`, `lib/orchestrator`, `app/aprobar` | Dueño de las pruebas unitarias del dinero |
| P3 Conversación | \[SUPUESTO\] por asignar | `lib/channels`, `lib/agent`, `api/whatsapp`, `api/chat` | Dueño de la cuenta de Twilio y de la llave de Gemini |
| P4 Panel y pitch | \[SUPUESTO\] por asignar | `app/panel`, `lib/invoices`, `README`, video | Scrum Master: cuida los tiempos, lleva `docs/ESTADO.md` y dirige el video |

**Scrum comprimido.**

- Hay 5 mini-sprints con su Sprint Goal (sección 10). La revisión de cada uno es una demo de 5 minutos sobre la URL de Vercel, no en local.
- Los check-ins duran 5 minutos y van al inicio de cada sprint: qué terminé, en qué sigo y qué me bloquea. Un bloqueo de más de 30 min se dice de inmediato.
- La mini-retro dura 3 minutos al cerrar cada sprint y deja una o dos acciones anotadas en `docs/ESTADO.md`.
- El PO puede reordenar el backlog en cada check-in. Durante el sprint, nadie agrega historias.
- **Congelamiento a las 2:00 a.m. del domingo.** Después de esa hora solo se arreglan errores y se pule el texto. Nada nuevo.

**Definition of Done.** Una historia está lista cuando:

- [ ] Cumple sus criterios de aceptación y se probó ejecutándola.
- [ ] Si toca dinero, tiene prueba unitaria en verde.
- [ ] `npm run lint` y `npm run typecheck` pasan.
- [ ] Está en `main` y el despliegue de Vercel quedó en verde.
- [ ] No rompe el guion de la demo (lo prueba quien sube).
- [ ] No tiene secretos ni datos reales.
- [ ] Si cambia lo que hace la demo, `docs/ESTADO.md` se actualiza.

**Flujo de trabajo (manda `CONTRIBUTING.md`).**

- Todo va directo a `main`, sin ramas ni PR. Se hace `git pull` antes de empezar y antes de subir.
- Commits pequeños en español con el ID de la historia: `H-10 propone saldo ocioso sobre el colchón`.
- Se sube cada vez que algo funciona, por lo menos cada hora.
- Si algo se rompe, se usa `git revert <commit>`. Nunca `push --force` ni `reset --hard`.
- Los contratos (`src/contratos/`) solo los cambia el dueño de contratos, después de un issue con la etiqueta `contrato`. Los pedidos entre módulos van como issues: `para:belo` (P1), `para:reglas` (P2), `para:whatsapp` y `para:agente` (P3), `para:interfaz` (P4). El protocolo completo está en `docs/GUIA-CLAUDE.md`, sección 9.
- Desde la 1:00 a.m. solo sube código quien haya corrido el guion de la demo completo en su máquina.
- Después del congelamiento, cada commit pasa `code-review` en nivel low.

**Calidad.**

- Las pruebas cubren primero lo crítico: el motor y el orquestador con Vitest (los casos Gherkin de la sección 5) y una prueba e2e con Playwright del guion en el chat web.
- `npm run lint` corre ESLint y Prettier. `npm run check` corre lint, typecheck y pruebas.
- `npm run seed` carga los datos de Francisco en Supabase o en memoria. `npm run dev` levanta todo con `BELO_MODE=mock` y `LLM_PROVIDER=none` sin ninguna llave.
- Antes de la entrega se corre `security-review` y la suite completa una sola vez.

**Cómo rendir 4 cuentas Claude Pro.** El uso se agota por ventanas de unas 5 horas, y Opus gasta más rápido que Sonnet.

- Sonnet por defecto. Opus solo para diseñar contratos o depurar algo difícil.
- Una sesión por historia, empezando por leer `docs/INSTRUCCIONES-IA.md` y la historia. `/clear` al terminar.
- Leer solo los archivos necesarios y mostrar solo el resumen de las pruebas.
- Si una cuenta se agota, esa persona pasa a tareas sin IA (probar en el teléfono, guion, grabación, README) y retoma cuando se reinicie la ventana.
- El bloque de descanso de 2:30 a 7:00 a.m. coincide con el reinicio de las ventanas, así que en la mañana hay cupo completo para arreglos.

## 10. Plan y cronograma

Hay cinco mini-sprints, desde el sábado a la 1:45 p.m. hasta el envío del domingo a las 10:30 a.m. (hora Colombia). Desde las 3:00 p.m. del sábado hay algo desplegado que corre de punta a punta.

| Sprint | Horario | Sprint Goal (lo que se demuestra al cerrar) | P1 Mateo | P2 Motor | P3 Conversación | P4 Panel y pitch |
| --- | --- | --- | --- | --- | --- | --- |
| S0 Arranque | Sáb 1:45 a 3:00 p.m. | En la URL de Vercel, "saldo" en el chat web responde con el saldo del mock | H-01, H-51, inicio de H-02 | Contratos con todos (15 min) e inicio de H-10 con pruebas | Cuenta de Twilio, sandbox y llave de Gemini. Router y chat web con "saldo" | Subir ESTADO, DECISIONES y BACKLOG al repo. Borrador en HackRadar y guion v0 |
| S1 Flujo central | 3:00 a 7:00 p.m. | Saldo ocioso de punta a punta en la web (propuesta, "1", aprobación tipo Belo, explicación). WhatsApp responde "saldo" | H-02, H-03 y una prueba de 45 min de OAuth del servidor con el MCP | H-10, H-20, H-23 | H-31 (webhook firmado), H-21 | H-50 panel de demo |
| S2 Día de Francisco | 7:30 a 11:30 p.m. | El día de Francisco corre por WhatsApp: saldo, saldo ocioso con aprobación, redondeo, "¿me alcanza?" y metas | H-04: grabar el clip real belotag. Apoyo a P3 | H-11, H-13, H-22, H-12 | Aprobación y mensajes proactivos por WhatsApp, H-32, H-33 | H-24 bitácora, guion final a las 9:00 p.m., reparto de speeches, README v1 |
| S3 Extras y estabilidad | 11:30 p.m. a 2:00 a.m. | Demo estable dos veces seguidas, con un extra de IA o de facturas | Prueba e2e del guion, seed, estabilidad | H-14, H-36 | H-34 intérprete IA, H-35 | H-40 y H-41 facturas |
| Congelamiento | 2:00 a 2:30 a.m. | Guion corrido dos veces, `security-review` y estado anotado | Todos | Todos | Todos | Todos |
| Descanso | 2:30 a 7:00 a.m. | (las ventanas de Claude se reinician) |  |  |  |  |
| S4 Entrega | Dom 7:00 a 10:30 a.m. | Video subido y entrega enviada | 7:00 arreglos y volver a unir el sandbox. 8:00 grabación de clips | Arreglos y speech | Arreglos y speech | 9:00 edición del video, README final. 10:30 envío |

**Puntos de control y línea de corte.** Lo que se sacrifica, en este orden:

1. **9:00 p.m.** Si WhatsApp no responde "saldo" desde Vercel, P1 apoya a P3 una hora. Si a las 10:00 p.m. sigue igual, WhatsApp queda solo con respuestas y la demo principal pasa al chat web.
2. **11:30 p.m.** Si el flujo central no corre completo por WhatsApp, se suspenden S3 y los extras, y todos trabajan en el flujo central.
3. **1:00 a.m.** Si las facturas no extraen bien una cuenta de cobro de ejemplo, se cortan.
4. Luego se cortan el intérprete IA (quedan regex y plantillas), la quincena, "dividir la cuenta" y el comparador de tasas.
5. **Nunca se corta:** saldo ocioso con aprobación y explicación, topes, chat web, panel de demo y video.

**Hitos fijos.** Clip real de Belo grabado antes de las 11:30 p.m. Guion del video listo a las 9:00 p.m. Envío en HackRadar a las 10:30 a.m. y reenvío si se mejora algo antes de las 12:00 p.m.

## 11. Experiencia, demo y pitch

La entrega es un video de 3 minutos o menos, con el problema, la solución y para quién es, contado por los integrantes y con clips cortos del producto funcionando. Desde la versión 5 el guion dura 2:00 y sigue la plantilla de la mentoría de 30X: hook y problema (20 s), qué construimos (20 s), demo (50 s), tecnología y por qué importa (10 s), equipo, qué sigue y cierre (20 s). El guion completo con tiempos, las preguntas que pueden hacer y el respaldo de 3:00 están en `docs/GUION.md`.

**Flujo principal pulido (lo que sale en cámara).**

1. Francisco escribe "saldo" y recibe su estado.
2. Le llega el pago de USD 1.800 y Belita propone repartirlo: impuestos y ahorro en dólares, lo del mes a pesos y el resto libre.
3. Responde "sí, adelante", recibe el link, aprueba con el código del correo y Belita cierra con el resultado y la meta avanzando.
4. El dólar sube a $4.200: Belita avisa una vez, propone cambiar la mitad de lo libre y dice que no sabe si seguirá subiendo.
5. Pregunta "¿me alcanza para unos tenis de 280 mil?" y escribe "por qué" para ver la regla y la cuenta. Un día antes del internet, Belita propone pagarlo.
6. Clip real: un belotag aprobado en Belo con el código del correo.

**Estados de carga y error que deben verse bien.** En WhatsApp: "Estoy revisando tu saldo…" si la respuesta tarda más de 3 s, un mensaje claro si la propuesta venció, otro si el número no está vinculado y otro si no entendió (con la lista de comandos). En la web: indicador de carga, error con botón de reintentar y pantalla de aprobación con cuenta regresiva.

**Plan B si algo falla.** No hay demo en vivo: el video se graba con todo ya probado. Si Twilio falla al grabar, el mismo flujo se graba en el chat web. Si Vercel falla, se graba en local. Si el clip real de Belo no sale, se muestra el flujo de aprobación simulado y se explica que el MCP ya ofrece preview y aprobación por link. Para el Demo Day: una checklist de previa (volver a unir el sandbox 30 min antes, reiniciar los datos, tener el chat web abierto) y el video como respaldo.

## 12. Riesgos

| Riesgo | Mitigación | Señal de alerta |
| --- | --- | --- |
| El webhook de Twilio no funciona en Vercel (firma, timeout, sandbox) | P3 lo prueba en S1 con "saldo" antes de construir más. Respuesta inmediata con TwiML y chat web idéntico | 9:00 p.m. sin respuesta desde Vercel |
| El tier gratuito de la IA limita o cambia | `LlmClient` con Groq y plantillas. Las llamadas a la IA quedan fuera del camino crítico | Errores 429 o latencia mayor a 5 s |
| Se agotan las cuentas Claude Pro a mitad de la noche | Sonnet por defecto, sesiones cortas y tareas sin IA preparadas por rol | Aviso de límite en dos cuentas a la vez |
| Conflictos de git por trabajar todos en `main` | Un dueño por carpeta, contratos cerrados en S0, pull y push cada hora | Un conflicto en `src/contratos/` o en el mismo archivo dos veces |
| Errores de plata (redondeo, decimales, doble propuesta) | Decimal en todo, motor puro con pruebas e idempotencia por llave | Una prueba del motor en rojo o un monto con decimales raros en pantalla |
| Alcance que crece por la noche | Congelamiento a las 2:00 a.m. y línea de corte. El PO dice que no | Historias nuevas después de las 11:30 p.m. |
| El clip real de Belo falla (correo, saldo, 403) | Hacerlo temprano (S2) y con Claude Desktop, que ya funciona | 11:00 p.m. sin clip |
| El video queda largo o poco claro | Guion a las 9:00 p.m., 3 min cronometrados y dos ensayos | Primer corte de más de 3:15 |
| Cansancio y errores de madrugada | Descanso de 2:30 a 7:00 a.m. y nada nuevo después del congelamiento | Commits sin probar después de la 1:00 a.m. |

## 13. Glosario, preguntas abiertas y revisión

**Glosario.**

| Término | Significa aquí |
| --- | --- |
| Colchón | Saldo mínimo en pesos que el agente nunca propone mover (300.000 COP por defecto) |
| Sobre | Etiqueta virtual sobre el saldo. No es una cuenta ni una alcancía de Belo |
| Meta | Sobre con monto objetivo y fecha |
| Apartar | Mover saldo a un sobre. Si implica cambiar de moneda, es una conversión que se aprueba en Belo |
| Propuesta | Lo que el agente sugiere. No mueve plata |
| Preview | Cotización creada en Belo (o en el mock) que espera la aprobación |
| Aprobación | Link y código por correo en Belo, o en la pantalla que lo imita. Nunca es el "1" del chat |
| Operación | Lo que pasa después del preview, con estado hasta `success` o `failed` |
| Vigía | Módulo que revisa los movimientos y detecta eventos |
| Reloj simulado | Hora de la demo, que el panel puede adelantar |
| Belotag | Alias de Belo para transferir entre cuentas, sin comisión |
| COLt | Token de peso colombiano en Belo. Ese día rendía cerca de 14% anual, contra 10% de USDT con promoción |
| Ventana de 24 h | Plazo de WhatsApp para enviar mensajes libres después del último mensaje del usuario |

**Preguntas abiertas.**

| Pregunta | Responsable | Opción por defecto |
| --- | --- | --- |
| ¿Quién toma P2, P3 y P4? | Mateo (PO) | Asignar en el check-in de las 1:45 p.m. según fortalezas |
| ¿El tier gratuito de Gemini responde bien en español y con PDF? | P3 | Sí. Si no, Groq para texto y facturas solo con texto pegado |
| ¿El servidor puede conectarse al MCP de Belo con OAuth? | P1 (45 min en S1) | No. Mock en la app y clip real por Claude Desktop |
| ¿Funciona la conversión de monedas en el MCP real? | P1 | No se usa en vivo. Solo en el mock |
| ¿Qué dos cuentas del equipo hacen el belotag real y por cuánto? | P1 | Mateo a otra cuenta del equipo, el mínimo posible |
| ¿Quién habla en cada parte del video? | P4 | Problema P4, solución P3, cómo funciona P2, por qué es viable P1 |
| ¿Qué teléfono hace de Francisco? | P3 | El de P3, unido al sandbox |

**Revisión antes de cerrar.**

- **¿Cada Must tiene criterios y cabe?** Todas las Must de producto tienen Gherkin en la sección 5. H-01, H-51, H-52 y H-53 se validan con su Definition of Done. Suman unas 20 h entre 4 personas, para unas 11 h de trabajo por persona hasta el congelamiento.
- **¿Hay algo demostrable desde el inicio?** Sí. El Sprint Goal de S0 ya corre de punta a punta en Vercel ("saldo").
- **¿Está cubierto cada criterio de evaluación?** Sí, en la sección 3, cada uno con una forma de comprobarlo.
- **¿Quedan supuestos sin confirmar?** Twilio gratis, el tier gratuito de la IA, la conversión en el MCP y la asignación de P2 a P4. Todos están en preguntas abiertas con su opción por defecto.
- **¿Qué se recortó del prompt y por qué?** Datos y ML quedan como una línea, porque no hay modelo propio: la IA es un servicio y solo interpreta y redacta. Las ramas se reemplazan por la regla del equipo (directo a `main`). Experiencia y demo se fusionaron con pitch. Seguridad se fusionó con no funcionales. La estimación es en horas y no en puntos, porque con 20 h es más clara. El diagrama del cronograma se dejó como tabla, porque cada fila es trabajo por persona y el equipo la va a editar.

**Fuentes.** Plan de servicios y comparación de ideas (nota interna del equipo en claude.ai, no pública; lo vigente está en este repositorio), repo [banca-agentica](https://github.com/MateoJara/banca-agentica) (`README.md`, `CONTRIBUTING.md`, `docs/belo-mcp.md`, `docs/GUIA-CLAUDE.md`; el antiguo `docs/plan.md` ya no está en el repo), [límites de la API de Gemini](https://ai.google.dev/gemini-api/docs/rate-limits) y [plan gratuito de Groq](https://community.groq.com/t/is-there-a-free-tier-and-what-are-its-limits/790).
