# Estado del proyecto

Lo lleva P4 (Scrum Master). Se actualiza en cada punto de control y en el mismo commit de cualquier
cambio que altere lo que hace la demo. El estado de cada historia vive en `docs/BACKLOG.md`; aquí va
solo lo que se puede mostrar hoy.

**Última actualización:** sáb 28 nov, 3:20 p.m. · Sprint actual: **S1 Flujo central** (3:00 a 7:00 p.m.)

**Demo desplegada:** https://banca-agentica-sandy.vercel.app (la URL sin "sandy" es de otro equipo).

## Sprint Goal actual
S1: saldo ocioso de punta a punta en la web (propuesta, "1", aprobación tipo Belo, explicación).
WhatsApp responde "saldo".

**S0 cumplido.** En Vercel, "saldo" en `/api/chat` responde $1.450.000 y 120,50 USDT, y `/`, `/chat`
y `/panel` cargan (probado sáb 3:00 p.m.).

## Qué funciona hoy (en `main`, 227 pruebas en verde)
- Esqueleto Next.js desplegado en Vercel (H-01, P1).
- `BeloMock` con saldos, movimientos, preview, aprobación con código y estado de la operación. Tasa
  fija 1 USDT = 4.000 COLt, sin comisión (H-02, P1; issue #6 cerrado).
- Tablas en Supabase y `npm run seed` con los datos de Laura (H-51, P1). Supabase devuelve los
  `numeric` como número: hay que leerlos con `::text`.
- Router de comandos "saldo", "menú", "ayuda" y "1/2/3" (H-32, P3).
- Chat web en `/chat` con el mismo router que WhatsApp (H-30, P3).
- Webhook de WhatsApp en `/api/whatsapp` con la firma de Twilio validada (H-31, P3). Falta probarlo
  desde el teléfono contra Vercel.
- Explicación de propuestas, respuestas 1/2/3 y "por qué" (H-21, P3).
- "¿Me alcanza para X?" con colchón (H-33, P3). Probado en Vercel.
- Motor: saldo ocioso (H-10), topes diario y mensual (H-23), redondeo en lote (H-11) y metas con
  sobres (H-13) (P2).
- Orquestador con una instancia compartida (`getOrchestrator()`): propuesta, preview, aprobación con
  código y estados (H-20, P2).
- Vigía con reloj simulado: detecta gasto, ingreso, saldo quieto y lote de redondeo (H-03, P1).
- Panel de demo en `/panel` (H-50, P4) conectado al vigía real: un gasto o ingreso simulado mueve el
  saldo del mock, adelantar el reloj corre el vigía y el panel muestra lo que detectó. Probado en
  local con el guion del video: tres gastos (23.400, 8.200 y 47.000) y +4 h dan "saldo quieto" con
  $1.371.400. Reiniciar vuelve saldos, movimientos, reloj, vigía y propuestas al inicio.
- README v1 con qué hace, cómo correrlo, la arquitectura y el link de la demo (H-52, P4).

## En curso
| Quién | Qué |
|---|---|
| P1 Mateo | Estado de la demo en Supabase (riesgo de memoria en Vercel); H-04 clip real en Belo |
| P2 Motor | Conectar las reglas al flujo del chat para el Sprint Goal de S1 |
| P3 Conversación | Probar WhatsApp en el teléfono; issue #5 (tipos desde `src/contratos`) |
| P4 Panel y pitch | H-24 bitácora en el panel; borrador en HackRadar; guion para las 9:00 p.m. |

## Roto o bloqueado
- **Riesgo para la grabación: el estado vive en memoria del servidor.** En Vercel, el reloj del panel
  se perdió una vez entre recargas (volvió a 9:00 a.m.) y otra vez se mantuvo en 6 recargas seguidas.
  Al mock, al orquestador y al panel les puede pasar lo mismo a mitad de una demo. Pedido a P1 en el
  issue #4: que el reloj y el estado de la demo queden en Supabase.

## Por confirmar
- "Apartar" en saldo ocioso = convertir a USDT [por confirmar, decide Mateo]. Cuando se confirme va a
  `docs/DECISIONES.md`.

## Próximos hitos
| Hora | Hito |
|---|---|
| Sáb 3:00 p.m. | Cierre de S0: "saldo" responde en Vercel |
| Sáb 7:00 p.m. | Cierre de S1: saldo ocioso de punta a punta en la web; WhatsApp responde "saldo" |
| Sáb 9:00 p.m. | Línea de corte de WhatsApp y guion del video cerrado |
| Sáb 11:30 p.m. | Clip real de Belo grabado; flujo central por WhatsApp o se suspenden los Should |
| Dom 1:00 a.m. | Facturas extraen bien o se cortan |
| Dom 2:00 a.m. | Congelamiento de funciones |
| Dom 8:00 a.m. | Grabación de clips |
| Dom 10:30 a.m. | Envío en HackRadar (límite 12:00 p.m.) |

## Acciones de las mini-retros
- (Se anotan una o dos al cerrar cada sprint.)
