# Backlog (ordenado por prioridad)

Fuente viva del estado de cada historia. Criterios de aceptación: sección 5 del documento maestro
(https://claude.ai/artifact/EyoQYU9KMAS8Hv4xJ89gi4). Estado: `pendiente`, `en curso`, `hecha`, `cortada`.
Al cambiar el estado, actualiza esta tabla en el mismo commit.

## Must (la demo no existe sin esto)

| Orden | ID | Historia | Est. | Dueño | Sprint | Estado |
|---|---|---|---|---|---|---|
| 1 | H-01 | Esqueleto Next.js desplegado en Vercel con Supabase y `.env.example` | 1 h | P1 | S0 | hecha |
| 2 | H-51 | `npm run seed` con los datos de Francisco (saldos, movimientos, contactos, metas) | 0,5 h | P1 | S0 | hecha |
| 3 | H-02 | `BeloClient` + `BeloMock` con las formas de respuesta de `docs/belo-mcp.md` | 1,5 h | P1 | S0-S1 | hecha |
| 4 | H-30 | Chat web con el mismo router que WhatsApp | 1,5 h | P3 | S0-S1 | hecha |
| 5 | H-32 | Comandos "saldo", "menú", "ayuda", "1/2/3" y mensaje no entendido | 1 h | P3 | S0-S2 | hecha |
| 6 | H-10 | Saldo ocioso sobre el colchón (50% del excedente tras 4 h) | 1,5 h | P2 | S0-S1 | hecha |
| 7 | H-23 | Topes diario y mensual validados en el orquestador | 0,5 h | P2 | S1 | hecha |
| 8 | H-20 | Propuesta → "1" → preview → aprobación tipo Belo → estados | 2 h | P2 | S1 | hecha |
| 9 | H-21 | Explicación (plantillas + IA opcional) y comando "por qué" | 1 h | P3 | S1 | hecha |
| 10 | H-03 | Vigía con reloj simulado (gasto, ingreso, inactividad) | 1 h | P1 | S1 | hecha |
| 11 | H-50 | Panel de demo: simular gasto o ingreso, adelantar reloj, reiniciar | 1 h | P4 | S1 | hecha |
| 12 | H-31 | WhatsApp por Twilio sandbox: webhook firmado, respuestas y aprobación | 2 h | P3 | S1-S2 | en curso |
| 13 | H-11 | Redondeo a sobre y propuesta en lote diario | 1 h | P2 | S2 | hecha |
| 14 | H-13 | Metas con sobres virtuales y comando "metas" | 1 h | P2 | S2 | hecha |
| 15 | H-33 | "¿me alcanza para X?" con colchón | 1 h | P3 | S2 | hecha |
| 16 | H-52 | README: qué hace, cómo correrlo, arquitectura | 0,5 h | P4 | S2 y S4 | en curso |
| 17 | H-53 | Video de 3 min o menos (ver `docs/GUION.md`) | 3 h | P4 + todos | S2 y S4 | pendiente |

## Should (en este orden; se cortan de abajo hacia arriba)

| Orden | ID | Historia | Est. | Dueño | Sprint | Estado |
|---|---|---|---|---|---|---|
| 18 | H-04 | Clip real: belotag aprobado en Belo (prueba de OAuth del servidor: 45 min máx.) | 1,5 h | P1 | S1-S2 | pendiente |
| 19 | H-22 | Vencimiento de 15 min con aviso a los 10 | 0,5 h | P2 | S2 | hecha |
| 20 | H-24 | Bitácora de propuestas y operaciones en el panel | 1 h | P4 | S2 | hecha |
| 21 | H-12 | Regla de quincena: al llegar un ingreso, proponer apartar % | 1 h | P2 | S2 | hecha |
| 22 | H-34 | Intérprete IA: frases libres y reglas ("deja siempre 300 mil") | 1,5 h | P3 | S3 | en curso |
| 23 | H-14 | Comparador COLt vs USDT en cada propuesta | 0,5 h | P2 | S3 | hecha |
| 24 | H-36 | "divide 180 mil entre 4, pagó @sofi" y "mándale 50 mil a mamá" | 1 h | P2 | S3 | hecha |
| 25 | H-40 | Facturas: extracción de campos con la IA (PDF, imagen o texto) | 2 h | P4 | S3 | en curso |
| 26 | H-41 | Guardianes de factura: variación > 20% y belotag distinto | 1 h | P4 | S3 | en curso |

## Rediseño D15 (Mateo, sáb noche)

Reemplaza el saldo ocioso cada 4 h (apagado en el seed) como historia de la demo. Detalle en D15
(`docs/DECISIONES.md`) y cifras en `docs/GUION.md` v2.

| ID | Historia | Dueño | Estado |
|---|---|---|---|
| H-60 | Francisco aprueba con palabras ("sí, adelante", "después", "no, gracias") | Mateo | hecha |
| H-61 | Dólar que se mueve en el mock y en el panel (`getFxRate`) | Mateo | hecha |
| H-62 | Reparto del pago en dólares: impuestos y ahorro en USDT, lo del mes a pesos, el resto libre | Mateo | hecha |
| H-63 | Alerta de tasa: dólar 3% sobre el promedio → cambiar la mitad de lo libre, una vez al día | Mateo | hecha |
| H-64 | Recordatorio de pago un día antes (internet, arriendo) y pago por belotag | Mateo | hecha |
| H-65 | Conversación tipo amigo con IA, memoria corta y barandales (sin cifras de la IA) | Mateo | hecha, probada con Gemini en producción |
| H-66 | Resumen quincenal ("resumen" y aviso el 15 y fin de mes) | Mateo | hecha |
| H-67 | Nunca dos propuestas esperando a la vez | Mateo | hecha |
| H-68 | Recordatorios desde el chat ("recuérdame pagar Netflix el 4") y aviso de pagos en dólares con la tasa de hoy | Mateo | hecha |
| H-69 | Cerebro v2: herramientas (dólar, ahorrar más, reglas, metas, abonos, cambiar, gastos, pagos), respaldo amable y seguridad | Mateo | hecha |
| H-69b | Recorrido guiado de la demo desde el chat (pago, dólar alto, día siguiente, reiniciar) | Mateo + sesión de pulido | en curso |

## Mejoras fuera del alcance (P2, D17)

Aprobadas por el equipo el sáb 28 en la noche. Detalle, criterios de "lista" y lo que toca a otros en
`docs/MEJORAS-P2.md`. Se cortan de abajo hacia arriba; lo que no esté a la 1:00 a.m. queda `cortada`.

| Orden | ID | Historia | Est. | Dueño | Sprint | Estado |
|---|---|---|---|---|---|---|
| 28 | H-70 | Pantalla "Tus reglas" (`/reglas`): qué revisa, qué propone, qué pregunta y qué no hace el agente, con sus números | 1,5 h | P2 | S3 | hecha |
| 29 | H-71 | Reglas editables desde `/reglas` (colchón, porcentajes, topes), por sesión (D16) | 2 h | P2 (+P3 integración) | S3 | hecha |
| 30 | H-72 | Comparador de perfiles (`/perfiles`): el mismo mes con tres perfiles de reglas, sin guardar nada | 2,5 h | P2 | S3 | hecha |
| 31 | H-73 | Pruebas de propiedades del dinero (`fast-check`, dependencia aprobada por P1) | 1,5 h | P2 | S3 | hecha |

## Rediseño visual y extras de interfaz (P3, D18 y D19) — en la rama `integracion-diseno`, sin unir a `main`

| ID | Historia | Est. | Dueño | Estado |
|---|---|---|---|---|
| H-80 | Estilo de `Mockups estilo/` con la identidad de belo.app en inicio, panel, chat, `/aprobar`, `/reglas` e `/historial` | 4 h | P3 | hecha en la rama |
| H-81 | Metas nuevas con fecha y aporte semanal sugerido; mover de un sobre a una meta | 1 h | P3 | hecha en la rama |
| H-82 | `/historial` con filtros y exportar CSV; Rechazar en la bitácora; campana de pendientes | 1 h | P3 | hecha en la rama |
| H-83 | `/aprobar`: Reenviar código (máximo 3) y Cancelar operación (contrato `awaiting_approval → rejected`) | 1 h | P3 | hecha en la rama; falta el issue `contrato` para P1 |
| H-84 | Tarjetas del chat web (saldo, propuesta, aprobación, vencimiento) y comando "reglas" | 1,5 h | P3 | hecha en la rama |
| H-85 | Voz en el chat web: dictar, leer en voz alta con la mejor voz en español | 1 h | P3 | hecha en la rama |
| H-86 | Facturas pegadas en el chat (issue #20) | 1 h | P3 | hecha en la rama |
| H-87 | Facturas por foto en el chat web: tomar foto, elegir de la galería, pegar o arrastrar; la lee Gemini y pasa por los mismos guardianes (D22) | 3 h | P3 | hecha en la rama `feat/facturas-por-foto` |
| H-88 | `/resumen`: dashboard del año como `Resumen.xlsx` (mes, semana, ingresos, presupuesto), animado, con descarga en Excel y PDF (D23) | 3 h | P3 | hecha en la rama `feat/dashboard-resumen` (H-87 es de la rama de facturas por foto) |
| H-89 | Excel = plantilla `Resumen.xlsx` del usuario con sus fórmulas; PDF = ese Excel convertido con todas sus hojas (D24) | 3 h | P3 | hecha en la rama `feat/resumen-plantilla` |
| H-90 | Categorías editables en `/resumen` y por el chat (D24) | 2 h | P3 | hecha en la rama `feat/resumen-plantilla` |
| H-91 | Pase de diseño con las guías Anti UI Slop, ThinkUI, Taste, Emil y Vercel (D25) | 2 h | P3 | hecha en la rama `feat/resumen-plantilla` |
| H-92 | Historial de pagos, bitácora y metas en tablas de Supabase (migración 007); `/resumen` y `/historial` leen de ahí, con CSV de pagos (D26) | 2 h | P3 | hecha en `Alpha1.0` (H-89 a H-91 son de la rama `feat/resumen-plantilla`) |
| H-93 | Datos de ejemplo con la historia de Francisco en `/resumen` y `/historial`, historial completo por mes y tipo, y presupuesto, topes por categoría y categorías editables desde `/reglas` (D28) | 2 h | P3 | hecha |

## Could

| Orden | ID | Historia | Est. | Dueño | Estado |
|---|---|---|---|---|---|
| 27 | H-35 | Horario permitido y modo pausa | 0,5 h | P3 | pendiente (D17: las reglas no se prenden ni se apagan desde `/reglas`) |

## Won't (esta vez)
Alcancías, subcuentas o bancos colombianos; botones interactivos; notas de voz; retos; fondo de
emergencia; "quién me debe"; simulador "¿y si?"; tono a gusto; gastos hormiga; resumen semanal
automático; celebraciones; conversión previa al pago de facturas; login y multiusuario.

## Línea de corte
9:00 p.m. WhatsApp responde "saldo" desde Vercel, o P1 apoya a P3 (10:00 p.m.: demo principal en web).
11:30 p.m. flujo central por WhatsApp, o se suspenden los Should. 1:00 a.m. facturas extraen bien, o se cortan.
2:00 a.m. congelamiento.
