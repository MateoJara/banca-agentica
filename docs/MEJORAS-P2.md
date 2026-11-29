# Mejoras de P2 fuera del alcance (aprobadas, D17)

Lo lleva P2 (Jose). Son cuatro mejoras que el equipo aprobó el sábado 28 en la noche porque vamos
adelantados. Suben puntos en la rúbrica sin tocar el núcleo de la plata que Mateo está rediseñando
(D15). Las historias y su estado viven en `docs/BACKLOG.md` (H-70 a H-73); aquí va el detalle, lo que
toca a otros y cómo se trabaja sin pisar a nadie.

**Para el Claude de cualquier integrante:** si tu tarea toca una de las carpetas de abajo o los
archivos que dicen "integración", lee este documento antes y avisa a P2.

**Indicaciones de Mateo (PO), sáb 28 en la noche. Mandan sobre todo lo demás de este documento:**
- H-70 (`/reglas`) y H-72 (comparador) son carpetas nuevas y **leen de lo que ya está en `main`**
  (seed, reglas, motor, orquestador, `getFxRate`, resumen): no copian ni reescriben datos ni lógica.
- H-73 (`fast-check`) aprobada. El cambio en `package.json` es una línea y lo hace P2.
- **No se hacen funciones de D15** (la antigua "mejora 5" de la propuesta): el resumen quincenal lo
  hizo otra sesión (fase 6, ya en `main`) y la alerta del dólar ya está hecha.

## Las cuatro mejoras

| ID | Mejora | Criterio de la rúbrica | Est. | Carpetas (nuevas) |
|---|---|---|---|---|
| H-70 | Pantalla **Tus reglas** (`/reglas`), solo lectura | Impacto (reglas claras, transparencia), Presentación | 1,5 h | `src/app/reglas/` |
| H-71 | Reglas editables: colchón, porcentajes y topes desde `/reglas` | Impacto, Viabilidad técnica | 2 h | `src/lib/rules/` |
| H-72 | **Comparador de perfiles** (`/perfiles`): un mismo mes de Francisco con tres perfiles de reglas | Innovación, Presentación | 2,5 h | `src/lib/profiles/`, `src/app/perfiles/` |
| H-73 | Pruebas de propiedades del dinero (`fast-check`) | Viabilidad técnica | 1,5 h | `src/lib/engine/*.property.test.ts` |

Orden: H-70 → H-71 → H-72 → H-73. Lo que no esté listo a la **1:00 a.m.** se corta (queda `cortada`
en el backlog). Después del congelamiento de las 2:00 a.m. solo arreglos.

### H-70 Tus reglas (solo lectura)
Una pantalla para el teléfono que le dice a Francisco, en frases cortas y con sus números reales, qué hace
su agente con la plata. Lee las mismas reglas y topes que usa el motor, así que no se desalinea.

- Secciones: **Lo que revisa** (saldos, movimientos, tasa del dólar), **Lo que te propone** (reparto
  del pago en sobres, cambio de dólares cuando está alto, pagos fijos un día antes de que venzan y
  pagos a tus contactos), **Lo que siempre te pregunta** (todo
  lo que mueve plata: link y código de Belo) y **Lo que el agente no hace** (aprobar por ti, pasar tus
  topes, pagarle a alguien que no está en tus contactos, pedirte el código en el chat, decidir montos
  con IA).
- Cada regla con su valor: porcentajes del reparto, monto mensual a pesos, umbral del dólar alto y
  topes ("$8.000.000 al día y $15.000.000 al mes", D15).
- Lista cuando: carga en local y en Vercel, cada número sale de las reglas reales (prueba que lo
  compara con el seed) y se lee bien a 375 px de ancho.

### H-71 Reglas editables
Francisco cambia colchón, porcentajes y topes desde `/reglas`. Cierra lo que ESTADO marca abierto: "deja
siempre 300 mil" responde que se cambia desde el panel, pero no había dónde.

- `src/lib/rules/`: guarda las reglas de cada Francisco en el estado de la demo con `registerDemoPart`
  (respeta D16: cada sesión tiene las suyas; WhatsApp usa la fila `francisco`). Valida con Zod: montos sin
  puntos de miles, porcentajes entre 0 y 100, topes mayores que cero. Reiniciar las vuelve al seed.
- Integración (un commit aparte cada una, con aviso):
  - `src/lib/orchestrator/index.ts` (P2): `franciscoRules` lee de `src/lib/rules/` en vez del seed. Se
    acuerda con Mateo porque está cambiando ese módulo (D15).
  - `src/lib/agent/index.ts` (P3): `getCushion` lee de `src/lib/rules/`. Lo pide un issue
    `para:agente`; lo conecta P3.
- Lista cuando: subir el colchón a 500.000 en `/reglas` cambia la siguiente propuesta y la respuesta
  de "¿me alcanza?", con pruebas; dos sesiones no ven las reglas de la otra.

### H-72 Comparador de perfiles
Una vista para el jurado: el mismo mes de Francisco con las cifras del guion v2 (el pago de USD 1.800, su
reparto y el dólar que sube a $4.200) pasado por tres perfiles de reglas, **Cuidadosa**, **Equilibrada** y **Ahorradora**, lado a lado. Muestra qué
propondría el agente en cada uno, cuánto iría a cada sobre y dónde un tope recorta o frena.

- Corre las funciones puras del motor que ya están en `main` (reparto del pago, alerta de tasa, topes)
  sobre una copia en memoria: **no guarda nada**, no crea propuestas ni toca la demo de nadie. Los
  perfiles solo cambian parámetros de reglas que ya existen; no hay lógica de plata nueva.
- No es el "simulador ¿y si?" del Won't: Francisco no simula sus decisiones. Es una vista fija que explica
  cómo las reglas cambian lo que hace el agente (ver D17).
- Lista cuando: los tres perfiles dan resultados distintos, cada número coincide con lo que haría el
  motor real (prueba) y cabe en una pantalla.

### H-73 Pruebas de propiedades del dinero
Miles de saldos, porcentajes y topes al azar comprueban invariantes del motor: nunca se propone más
del saldo ni del espacio que deja el tope, el saldo final cuadra al peso y ningún monto sale con más
de dos decimales.

- Necesita `fast-check` como dependencia de desarrollo. Mateo (P1) lo aprobó: P2 agrega la línea en
  `package.json` (y el `package-lock.json` que genera `npm install`) en un commit propio, sin tocar
  ninguna otra dependencia.
- Lista cuando: corren en `npm test` en menos de 5 s y el CI sigue verde.

## Mejoras del dom 29 (la entrega pasó a las 5:00 p.m.)

Con el plazo nuevo el equipo siguió desarrollando después de las 2:00 a.m. (de 1:42 a 2:49 a.m., 19
commits). Todo en `main` y desplegado; las primeras cuatro filas, `/api/salud` y el código legible de
`/aprobar` se verificaron en producción, el resto en local. 903 pruebas en verde al terminar.

| Qué | Dónde | Lista cuando |
|---|---|---|
| "¿Cuándo llegas a tu meta?": meses y mes de llegada según el % de ahorro, en vivo antes de guardar | `src/lib/engine/goal-eta.ts`, `src/app/reglas/goal-eta.tsx` | Con los números del seed da 14 meses (enero de 2028); más % nunca llega más tarde (fast-check) |
| Proyección a 3, 6 y 12 meses por perfil y fecha de la meta | `src/lib/profiles/projection.ts`, `/perfiles` | Sale del reparto que propone el motor; si un tope lo frena, no suma nada |
| Revisión de accesibilidad de `/aprobar` y `/reglas` | `src/app/aprobar/[ref]/page.tsx`, `src/app/reglas/save-button.tsx` | El código del correo simulado se lee en modo oscuro; "Guardando…" al guardar; cabe en 375 px |
| Revisión de seguridad | `src/app/api/chat/route.ts`, `src/lib/channels/rate-limit.ts`, `src/app/api/belo-mcp/route.ts` | 20 mensajes por minuto por navegador (429 después); token de `/api/belo-mcp` en tiempo constante |
| Confirmar antes de cancelar en `/aprobar` | `src/app/aprobar/[ref]/cancel-button.tsx` | El primer toque pregunta; el foco queda en "No" |
| Pantallas de error y 404 en español | `src/app/error.tsx`, `global-error.tsx`, `not-found.tsx` | Probadas en local forzando un error (global-error solo compila: no se pudo forzar) |
| Dos jurados a la vez (D16) | `src/e2e/sesiones.test.ts` | Falla si las dos sesiones comparten fila (comprobado) |
| Historial de cambios de reglas y "Deshacer" | `src/lib/rules/store.ts`, `/reglas` | Web y chat quedan registrados; deshacer vuelve al valor anterior; por sesión; Reiniciar lo borra |
| "Tu próximo pago" y aviso de topes | `src/lib/rules/preview.ts`, `src/app/reglas/split-preview.tsx` | Usa `evaluateIncomeSplit` y `applyCaps`; coincide con `/perfiles` (Cuidadosa frenada) |
| "Usar este perfil" | `src/lib/profiles/apply.ts`, `src/app/perfiles/actions.ts` | Pasa por `updateRules`: misma validación, historial y deshacer; no prende ni apaga reglas |
| Diagnóstico `/api/salud` | `src/lib/health.ts`, `src/app/api/salud/route.ts` | Probado en producción; nunca muestra llaves ni si `/api/belo-mcp` tiene token |
| Descargar y borrar mis datos (Ley 1581) | `src/lib/privacy/my-data.ts`, `src/app/api/mis-datos/route.ts`, `/privacidad` | Solo el Francisco propio (403 en modo grabación); la descarga nunca trae el código de aprobación |
| "A tu ritmo llegas en…" en `/metas` | `goalEtaFromPace` y `goalDeposits` en `src/lib/engine/goal-eta.ts`, `src/app/metas/page.tsx` | Abonos de los últimos 30 días leídos de la bitácora con la regla del orquestador (`src/e2e/metas-ritmo.test.ts`); el Ahorro se muestra en dólares |
| Deshacer queda en el historial | `src/lib/rules/store.ts` | "Deshiciste" arriba, el cambio deshecho marcado; deshacer otra vez toma el anterior |
| Barra de topes del panel (arreglo) | `src/app/panel/overview.ts` (de Daniel, con permiso) | Cuenta el reparto del pago por su equivalente en pesos (`src/e2e/topes-panel.test.ts`) |
| Aviso de vencimiento en `/aprobar` | `src/app/aprobar/[ref]/countdown-alert.ts` | Rojo en los últimos 2 min; anuncia a 2 min, 1 min y 0 (estado rojo no visto en el navegador) |

Lo que esto dejó pendiente para otros está en `docs/ESTADO.md`, "Avisos pendientes para el equipo".

## Lo que toca a otros (no lo cambia P2)

| Qué | Dueño | Cómo se pide |
|---|---|---|
| Línea de integración en `src/lib/orchestrator/index.ts` (H-71) | P2, de acuerdo con Mateo | Aviso en el chat y commit propio |
| `getCushion` lee las reglas editables (H-71) | P3 | Issue `para:agente` |
| "Deja siempre 300 mil" guarda el colchón en `src/lib/rules/` (H-71 + H-34) | P3 | Mismo issue |
| `fast-check` en `package.json` (H-73) | P2, aprobado por P1 | Commit propio, solo esa dependencia |
| Links a `/reglas` y `/perfiles` desde la página de inicio | P4 | Comentario en el issue #19 |
| Rutas nuevas en el README | P4 | Issue `para:interfaz` cuando estén en `main` |
| Guion del video: posible clip de 10 s de `/reglas` o `/perfiles` | P4 | El guion v2 (D15) no tiene espacio reservado; P4 decide si entra. P2 no edita `docs/GUION.md` |
| `docs/ESTADO.md` "Sigue abierto: deja siempre 300 mil" | P4 | Se cierra cuando H-71 y el issue de P3 estén en `main` |

## Cómo trabaja P2 sin pisar a nadie

| Zona | Quién | Cómo |
|---|---|---|
| `src/app/reglas/`, `src/app/perfiles/`, `src/lib/rules/`, `src/lib/profiles/` | Solo P2 | A `main` cuando esté listo (abajo) |
| Archivos nuevos `src/lib/engine/*.property.test.ts` | Solo P2 | A `main` cuando esté listo |
| Archivos existentes de `src/lib/engine/` y `src/lib/orchestrator/` | Mateo los está cambiando (D15) | P2 no los toca; si hace falta, se habla con Mateo antes |
| `src/lib/agent/`, `src/app/panel/`, `src/app/page.tsx`, `package.json` (salvo la línea de `fast-check`), `src/contratos/`, `docs/GUION.md` | P3, P4, P1 | Issue con su etiqueta |
| Funciones nuevas de D15 (resumen, alertas, recordatorios) | Mateo y su otra sesión | P2 no las hace (indicación de Mateo) |

1. Antes de empezar cada historia: `git pull`, leer `docs/ESTADO.md`, `docs/DECISIONES.md` y los issues
   `para:reglas`.
2. **Nada sube a `main` a medias.** Cada historia se termina en local y solo se sube cuando pasa
   `npm run check`, el code-review en nivel low y la prueba a mano. Antes del push: `git pull`, otra vez
   `npm run check` y, si cambió algo de otros, correr el guion de la demo en local.
3. Commits chicos con el ID (`H-70 pantalla Tus reglas`). La integración con módulos de otros va en un
   commit propio, nunca mezclada.
4. Las pantallas nuevas no se enlazan desde ningún lado hasta que el equipo las vea: existen en su URL
   y nadie llega por accidente durante una grabación.
5. Probar en local **sin** `SUPABASE_URL` ni `SUPABASE_SERVICE_ROLE_KEY` en `.env.local`, para no
   escribir la demo de producción (ESTADO).
6. Si una mejora empieza a necesitar tocar el núcleo de la plata (motor, orquestador, contratos), se
   para y se habla con Mateo.
7. Al cerrar cada historia: estado en `docs/BACKLOG.md` en el mismo commit y una línea en
   `docs/ESTADO.md` si cambia lo que se puede mostrar.
8. **Revisión entre tareas, cada vez.** Al terminar una tarea y antes de empezar la siguiente (en cada
   prompt nuevo): `git pull`, leer lo que entró desde la última revisión (`git log` y `git diff` de los
   commits nuevos, más `docs/ESTADO.md`, `docs/DECISIONES.md`, `src/contratos/` y los issues abiertos),
   correr `npm run check` y buscar incompatibilidades con estas mejoras: firmas o tipos que cambiaron,
   reglas o topes nuevos de D15, rutas o carpetas que otro tomó, decisiones que contradicen el plan. Si
   algo puede romper la demo o choca con el plan, se para, se avisa al equipo y se ajusta este documento
   (y el backlog) **antes** de seguir.
