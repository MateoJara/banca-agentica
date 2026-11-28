# Estado del proyecto

Lo lleva P4 (Scrum Master). Se actualiza en cada punto de control y en el mismo commit de cualquier
cambio que altere lo que hace la demo. El estado de cada historia vive en `docs/BACKLOG.md`; aquí va
solo lo que se puede mostrar hoy.

**Última actualización:** sáb 28 nov, 2:30 p.m. · Sprint actual: **S0 Arranque** (1:45 a 3:00 p.m.)

## Sprint Goal actual
S0: en la URL de Vercel, "saldo" en el chat web responde con el saldo del mock.

## Qué funciona hoy
- Esqueleto Next.js con `BeloMock` y los saldos de Laura en `/` (H-01, P1).
- Router de comandos "saldo", "menú", "ayuda" y "1/2/3" con pruebas (H-32, P3).
- Panel de demo en `/panel` (H-50, P4), probado en local: simular gasto o ingreso, adelantar el
  reloj 1 h o 4 h y Reiniciar (vuelve saldos, movimientos y reloj a los datos de Laura).
  Limitaciones hasta que P1 cierre el issue #4: los movimientos simulados no cambian el saldo del
  mock, adelantar el reloj no dispara el vigía y el estado vive en memoria (en Vercel puede no
  persistir entre invocaciones, igual que el mock).

## En curso
| Quién | Qué |
|---|---|
| P1 Mateo | H-01 esqueleto Next.js + Vercel + Supabase, H-51 seed de Laura, inicio de H-02 `BeloClient` |
| P2 Motor | Contratos con todos (15 min), inicio de H-10 saldo ocioso con pruebas |
| P3 Conversación | Twilio sandbox y llave de Gemini; router y chat web con "saldo" |
| P4 Panel y pitch | H-50 panel de demo (versión simulada lista; falta conectar con el vigía y el mock, issue #4). Borrador en HackRadar |

## Qué falta para el Sprint Goal
- [ ] Esqueleto Next.js desplegado en Vercel (H-01).
- [ ] `BeloMock` responde el saldo de Laura (H-02, H-51).
- [ ] Chat web con el comando "saldo" (H-30, H-32).
- [ ] Contratos pasados a `src/contratos/` desde `docs/contratos.md`.

## Roto o bloqueado
- Nada reportado.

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
