# Instrucciones para el asistente de IA (Claude Code)

Léelo al empezar cada sesión, junto con la historia que vas a hacer en `docs/BACKLOG.md`.
Fuente de verdad del producto: el documento maestro (https://claude.ai/artifact/EyoQYU9KMAS8Hv4xJ89gi4).
Si algo choca, mandan `CONTRIBUTING.md` y `docs/DOCUMENTO-MAESTRO.md`; marca `[por confirmar]` y pregunta.

## Qué construimos
Belita, una agente que le propone a Francisco (usuario ficticio: trabaja remoto y le pagan en dólares)
qué hacer con cada pago desde WhatsApp: propone con reglas, él aprueba en Belo, el agente explica. Entrega dom 29 nov, 12:00 p.m. (hora Colombia); congelamiento
dom 29 nov, 2:00 a.m.

## Stack
- Next.js 15 (App Router, TypeScript) en Vercel · Supabase Postgres (solo desde el servidor).
- `decimal.js` para dinero · Zod para validar · Vitest · Playwright (solo el guion de la demo) · ESLint + Prettier.
- WhatsApp: Twilio sandbox (`twilio`). IA: Gemini Flash tier gratuito detrás de `LlmClient`
  (`LLM_PROVIDER=gemini|groq|none`); `none` usa regex y plantillas.
- Belo: interfaz `BeloClient` (`BELO_MODE=mock|mcp`). Por defecto `mock`.

## Comandos
```bash
npm install
cp .env.example .env.local     # sin llaves también corre: BELO_MODE=mock, LLM_PROVIDER=none
npm run seed                   # datos de Francisco
npm run dev                    # http://localhost:3000 (chat en /, panel en /panel)
npm run check                  # lint + typecheck + pruebas
npm test -- <archivo>          # solo la prueba que falló
```
[SUPUESTO] Los scripts los crea P1 en H-01; si no existen aún, pregúntale antes de inventarlos.

## Carpetas y dueños (no toques la de otro sin avisar)
| Carpeta | Dueño |
|---|---|
| `src/lib/belo`, `src/lib/watcher`, `src/lib/db`, config | P1 Mateo |
| `src/lib/engine`, `src/lib/orchestrator`, `src/app/aprobar` | P2 (Mateo está cambiando motor y orquestador por D15: coordinar con los dos) |
| `src/lib/rules`, `src/lib/profiles`, `src/app/reglas`, `src/app/perfiles` | P2 (mejoras D17, ver `docs/MEJORAS-P2.md`) |
| `src/lib/channels`, `src/lib/agent`, `src/app/api/whatsapp`, `src/app/api/chat` | P3 |
| `src/app/panel`, `src/lib/invoices`, `README.md` | P4 |
| `src/contratos/` (borrador en `docs/contratos.md`) | P1 Mateo, integrador y dueño de contratos: cambios solo tras un issue `contrato` |

## Forma de trabajar
1. Una historia por sesión. `git pull` al empezar.
2. Lee solo los archivos necesarios. Escribe un plan corto (archivos que tocas y cómo lo pruebas) y
   espera el OK antes de tocar más de un archivo.
3. Primero las pruebas de lo crítico (los casos Gherkin de la historia), luego el código.
4. Verifica ejecutando (prueba, build o pantalla). Nunca digas que funciona sin haberlo corrido.
   Muestra solo el resumen de las pruebas.
5. Commits pequeños en español con el ID: `H-10 propone saldo ocioso sobre el colchón`.
6. Push solo cuando la persona lo pida: `git pull`, resolver conflictos, `git push`.
7. Pedidos a otro módulo: issue con su etiqueta (`para:belo` P1, `para:reglas` P2, `para:whatsapp` y
   `para:agente` P3, `para:interfaz` P4) y sigue con la versión simulada. Protocolo completo:
   `docs/GUIA-CLAUDE.md`, sección 9.
8. Ante ambigüedad, pregunta. Si cambia lo que hace la demo, propone actualizar `docs/ESTADO.md`.
9. Ahorra cupo: usa Sonnet; Opus solo para diseño difícil. `/clear` al cerrar la historia.

## Reglas no negociables
- Directo a `main`, sin ramas ni PR. Nunca `push --force` ni `reset --hard`; los errores se deshacen con `git revert`.
- Dinero siempre con `Decimal` o string decimal; nunca `number`, nunca `parseFloat`.
- La IA nunca decide montos ni llama a `BeloClient`: solo interpreta texto a un comando validado con Zod y redacta.
- Toda operación: llave de idempotencia (usuario + regla + periodo), estados explícitos que solo avanzan
  (`proposed → awaiting_approval → pending → success|failed`, más `expired`, `rejected`, `blocked`),
  topes validados en el servidor.
- El bot nunca pide el código de Belo.
- Webhook de Twilio: validar `X-Twilio-Signature`; solo el número vinculado da órdenes.
- Secretos solo en `.env.local` y Vercel. Repo público: cero datos reales, cero llaves en código o logs.
- Todo debe correr con `BELO_MODE=mock` y `LLM_PROVIDER=none`.
- Nada de operaciones reales en Belo sin que la persona lo pida en ese momento.
- Después de las 2:00 a.m. del domingo: solo arreglos. Antes de subir algo que toca dinero o Belo: `code-review` en nivel low.

## Definition of Done
- [ ] Cumple los criterios de aceptación y se probó ejecutándolo.
- [ ] Si toca dinero, tiene prueba unitaria en verde.
- [ ] `npm run check` pasa.
- [ ] Está en `main` y el despliegue de Vercel quedó en verde.
- [ ] El guion de la demo sigue corriendo.
- [ ] Sin secretos ni datos reales.
- [ ] `docs/ESTADO.md` actualizado si cambió lo que hace la demo.

## Respuestas
En español y corto: qué hiciste, qué falta y qué tiene que decidir la persona.
