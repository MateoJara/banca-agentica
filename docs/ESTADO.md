# Estado del proyecto

Lo lleva P4 (Scrum Master). Se actualiza en cada punto de control y en el mismo commit de cualquier
cambio que altere lo que hace la demo. El estado de cada historia vive en `docs/BACKLOG.md`; aquí va
solo lo que se puede mostrar hoy.

**Última actualización:** sáb 28 nov, 2:55 p.m. · Sprint actual: **S0 Arranque** (cierra 3:00 p.m.); sigue **S1 Flujo central** (3:00 a 7:00 p.m.)

## Sprint Goal actual
S0: en la URL de Vercel, "saldo" en el chat web responde con el saldo del mock.
S1: saldo ocioso de punta a punta en la web (propuesta, "1", aprobación tipo Belo, explicación).
WhatsApp responde "saldo".

## Qué funciona hoy (en `main`, 99 pruebas en verde)
- Esqueleto Next.js con `BeloMock` y los saldos de Laura en `/` (H-01, P1).
- Router de comandos "saldo", "menú", "ayuda" y "1/2/3" (H-32, P3).
- Chat web en `/chat` con el mismo router que WhatsApp (H-30, P3).
- Webhook de WhatsApp en `/api/whatsapp` con la firma de Twilio validada (H-31, P3). Falta probarlo
  desde el teléfono contra Vercel.
- Regla de saldo ocioso en el motor, como función pura con pruebas (H-10, P2).
- Orquestador: propuesta, preview, aprobación con código y estados, contra un Belo falso (H-20, P2).
  Falta conectarlo al `BeloMock` (issue #6) y al chat.
- Panel de demo en `/panel` (H-50, P4): simular gasto o ingreso, adelantar el reloj 1 h o 4 h y
  Reiniciar. Hasta que P1 cierre el issue #4, los movimientos simulados no cambian el saldo del mock
  y adelantar el reloj no dispara el vigía.
- Explicación de propuestas, respuestas 1/2/3 y comando "por qué" (H-21, P3).
- README v1 con qué hace, cómo correrlo y la arquitectura (H-52, P4).
- Todo el estado (mock, orquestador, panel) vive en memoria del servidor: en Vercel puede perderse
  entre invocaciones hasta que pase a Supabase.

## En curso
| Quién | Qué |
|---|---|
| P1 Mateo | H-02 `BeloMock` con preview y aprobación (issue #6), H-03 vigía y reloj (issue #4), H-51 seed |
| P2 Motor | Conectar el orquestador al mock; H-23 topes diario y mensual |
| P3 Conversación | Probar WhatsApp en el teléfono; issue #5 (tipos desde `src/contratos`) |
| P4 Panel y pitch | Conectar el panel al vigía cuando llegue; borrador en HackRadar; guion para las 9:00 p.m. |

## Qué falta para el Sprint Goal de S0
- [ ] Confirmar que `main` está desplegado en Vercel y que "saldo" responde en `/chat` [por confirmar con Mateo].
- [x] `BeloMock` responde el saldo de Laura.
- [x] Chat web con el comando "saldo".
- [x] Contratos en `src/contratos/`.

## Roto o bloqueado
- **Issue #6 (bloqueo):** `BeloMock` todavía no tiene preview ni aprobación con código. Frena el
  flujo central del S1 (P2 espera a P1).
- Issue #4: el panel espera las funciones del vigía y del reloj.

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
