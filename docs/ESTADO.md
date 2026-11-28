# Estado del proyecto

Lo lleva P4 (Scrum Master). Se actualiza en cada punto de control y en el mismo commit de cualquier
cambio que altere lo que hace la demo. El estado de cada historia vive en `docs/BACKLOG.md`; aquí va
solo lo que se puede mostrar hoy.

**Última actualización:** sáb 28 nov, 3:15 p.m. · Sprint actual: **S1 Flujo central** (3:00 a 7:00 p.m.)

**Demo desplegada:** https://banca-agentica-sandy.vercel.app (la URL sin "sandy" es de otro equipo).

## Sprint Goal actual
S1: saldo ocioso de punta a punta en la web (propuesta, "1", aprobación tipo Belo, explicación).
WhatsApp responde "saldo".

**S0 cumplido.** En Vercel, "saldo" en `/api/chat` responde $1.450.000 y 120,50 USDT, y `/`, `/chat`
y `/panel` cargan (probado sáb 3:00 p.m.).

## Qué funciona hoy (en `main`, 177 pruebas en verde)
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
- Panel de demo en `/panel` (H-50, P4): simular gasto o ingreso, adelantar el reloj y Reiniciar
  (también borra las propuestas del orquestador). Hasta que P1 cierre el issue #4, los movimientos
  simulados no cambian el saldo del mock y adelantar el reloj no dispara el vigía.
- README v1 con qué hace, cómo correrlo, la arquitectura y el link de la demo (H-52, P4).

## En curso
| Quién | Qué |
|---|---|
| P1 Mateo | H-03 vigía, reloj y funciones del panel (issue #4) |
| P2 Motor | Conectar las reglas al flujo del chat para el Sprint Goal de S1 |
| P3 Conversación | Probar WhatsApp en el teléfono; issue #5 (tipos desde `src/contratos`) |
| P4 Panel y pitch | Conectar el panel al vigía cuando llegue; borrador en HackRadar; guion para las 9:00 p.m. |

## Roto o bloqueado
- **Riesgo para la grabación: el estado vive en memoria del servidor.** En Vercel, el reloj del panel
  se perdió una vez entre recargas (volvió a 9:00 a.m.) y otra vez se mantuvo en 6 recargas seguidas.
  Al mock, al orquestador y al panel les puede pasar lo mismo a mitad de una demo. Pedido a P1 en el
  issue #4: que el reloj y el estado de la demo queden en Supabase.
- Issue #4: el panel espera las funciones del vigía y del reloj.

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
