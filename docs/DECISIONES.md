# Registro de decisiones

Sirve para explicarle cada decisión al jurado. Las decisiones nuevas se agregan al final con fecha,
hora y quién decidió. Una decisión reemplazada no se borra: se marca **[reemplazada por Dn]**.

Formato: `| # | Fecha y hora | Quién | Contexto | Decisión | Alternativa descartada |`

## Decisiones de arranque (del documento maestro, sección 8)

| # | Fecha y hora | Quién | Contexto | Decisión | Alternativa descartada |
|---|---|---|---|---|---|
| D1 | 28 nov | Equipo | Tres ideas evaluadas el 28 nov | Ampliar la Idea 1 (ahorro cotidiano) con WhatsApp y facturas como apoyo | PayBelo solo: más riesgo y menos impacto cotidiano |
| D2 | 28 nov | Equipo | 20 h y el usuario prioriza WhatsApp | WhatsApp es Must y las facturas son Should, lo primero que se corta | Facturas como Must |
| D3 | 28 nov | Equipo | El MCP da 403 desde Claude Code, no tiene eventos y la aprobación llega por correo | `BeloMock` por defecto. La operación real belotag va en un clip aparte | Demo en vivo contra Belo real: depende del correo y de la red |
| D4 | 28 nov | Equipo | No hay API de Claude con crédito | Gemini Flash en tier gratuito detrás de `LlmClient`, con Groq y plantillas como respaldo | Pagar la API, o un modelo local (no corre en Vercel) |
| D5 | 28 nov | Equipo | La IA no debe decidir sobre dinero | La IA solo interpreta y redacta. Un motor determinista con Decimal calcula los montos | Un agente con herramientas de transferencia |
| D6 | 28 nov | Equipo | El MCP no mueve plata a alcancías | Sobres y metas virtuales sobre el saldo. Ahorrar es convertir a USDT o quedarse en COLt, que ya rinde | Usar alcancías reales |
| D7 | 28 nov | Equipo | Vercel no persiste archivos locales y Mateo ya tiene cuentas | Vercel + Supabase Postgres | SQLite o JSON local |
| D8 | 28 nov | Equipo | Hay 4 personas en el mismo repo | Un monolito modular con un dueño por carpeta y directo a `main` (regla del equipo) | Microservicios, o ramas con PR |
| D9 | 28 nov | Equipo | Vercel Hobby no tiene cron por minuto | El vigía corre al recibir un mensaje y desde el panel, con reloj simulado | Cron externo |
| D10 | 28 nov | Equipo | El sandbox exige la ventana de 24 h | En la demo, Laura escribe primero. Lo que queda fuera de la ventana espera en el panel | Plantillas aprobadas de Meta |

## Decisiones durante el hackathon

| # | Fecha y hora | Quién | Contexto | Decisión | Alternativa descartada |
|---|---|---|---|---|---|
| D11 | 28 nov, 3:30 p.m. | Mateo (P1) | En Vercel cada ruta puede correr en una instancia distinta, así que el mock, el reloj, el vigía y las propuestas en memoria no se comparten (una cotización hecha por WhatsApp no aparece en `/aprobar`) | Estado de la demo en una fila de Supabase (`demo_state`). Cada ruta se envuelve en `withDemoState` (`@/lib/db/demo-state`), que carga, corre y guarda con control de versión. Sin llaves sigue en memoria | Reescribir los almacenes como asíncronos sobre tablas (no da el tiempo), o grabar solo en local con túnel (queda como plan B) |
| D12 **[reemplazada por D15]** | 28 nov, 3:50 p.m. | Mateo (PO) | La propuesta de saldo ocioso pasa pesos (COLt, ~14% anual) a USDT (~10%), y el mensaje muestra las dos tasas: sin contexto parece una mala decisión | "Apartar" en saldo ocioso es convertir a USDT y se presenta como **ahorro en dólares**: protege el ahorro de la devaluación del peso. El mensaje lo dice y muestra la diferencia de tasas con honestidad. El redondeo se queda en COLt como sobre virtual | No convertir y dejar el excedente en un sobre de COLt (la única operación real sería el belotag) |
| D13 | 28 nov, 4:20 p.m. | Mateo (PO) | La cuenta gratis de Twilio ya no deja configurar el webhook del sandbox de WhatsApp sin cargar saldo, así que los mensajes no llegan a la app | Cargar saldo mínimo a la cuenta de Twilio de P3 para usar el sandbox con el webhook en Vercel. El chat web sigue como respaldo idéntico | Solo chat web (sin WhatsApp en el video), o migrar al número de prueba de WhatsApp Cloud API de Meta (unas 2 h de cambios) |
| D14 | 28 nov, 7:40 p.m. | Mateo (PO) | La app debía usar el MCP de Belo, pero conectar la cuenta real del servidor exige OAuth con regreso a localhost y mostraría plata real | El Belo simulado se expone como servidor MCP con los nombres de herramientas de Belo, y la app lo usa por MCP (`BELO_MODE=mcp`). Los datos siguen siendo ficticios, lo que permite mostrar más funciones. Pasar a Belo real es cambiar el transporte y el token | Conectar la cuenta real de Mateo (solo lectura en el tiempo que queda), o seguir llamando al simulador directo |
| D15 | 28 nov, 8:10 p.m. | Mateo (PO) | "Ahorrar es pasar a dólares" (D12) se cae al presentarlo: pasa plata de ~14% a ~10%. Además, avisar cada 4 h de saldo quieto molesta y no sirve si Laura está dormida | Rediseño por fases sin tocar el núcleo de la plata (motor, aprobación con código, topes y estados). Laura trabaja remoto y le pagan en dólares. El agente actúa en momentos que importan: al llegar el pago lo reparte en sobres (impuestos, ahorro, gastos), avisa cuando el dólar está alto para cambiar, recuerda pagos que vencen y manda un resumen quincenal. Laura aprueba con palabras ("sí, adelante"). La IA conversa con tono de amigo y memoria corta, pero solo propone acciones de una lista cerrada que valida Zod. Contrato: `BeloClient.getFxRate()` (pesos por USDT y promedio de 30 días); en el simulador es la herramienta `belo_get_fx_rate`, en Belo real saldría de `belo_preview_swap`. Fase 2: regla `income_split` y `Proposal.envelopes` (abonos a varios sobres); los topes se cuentan en pesos con `inputs.copEquivalent` y suben a 8 y 15 millones. Fase 3: el reparto cambia solo lo del mes (`monthlyPesos`) y deja el resto libre en dólares; regla `fx_alert` y evento `fx_rate`: si el dólar está 3% o más sobre el promedio del mes, propone cambiar la mitad de lo libre, como mucho una vez al día. Reemplaza a D12 | Dejar D12 y solo ajustar el pitch, o reescribir también el núcleo de la plata (riesgo de no llegar estable al video) |
