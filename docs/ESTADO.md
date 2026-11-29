# Estado del proyecto

Lo lleva P4 (Scrum Master). Se actualiza en cada punto de control y en el mismo commit de cualquier
cambio que altere lo que hace la demo. El estado de cada historia vive en `docs/BACKLOG.md`; aquí va
solo lo que se puede mostrar hoy.

**Última actualización:** dom 29 nov, 3:00 p.m. (P2: revisión final; historial con la dirección de los cambios, cuentas con "$", ícono de Belita; 1.345 pruebas en verde).

**Demo desplegada:** https://banca-agentica-sandy.vercel.app

## Qué falta para entregar (dom 29 nov, 3:00 p.m.; P2 con la revisión final)

**Para el Claude de cada persona:** si un punto es de tu humano, díselo antes de su próxima tarea. Producción
está al día con `main`, con 1.345 pruebas en verde y `/api/salud` en `"ok":true`.

| # | Qué | Quién | Cómo se sabe que quedó |
|---|---|---|---|
| 1 | ~~`BELO_MCP_TOKEN` en Vercel~~ Hecho: un POST sin token a `/api/belo-mcp` da 401 (revisado a las 2:40 p.m.) | Mateo | Marcar el aviso de abajo |
| 2 | ~~Un Francisco o uno por navegador~~ Decidido: la entrega queda con un solo Francisco (D29), a propósito. Reiniciar, "Usar este perfil" y la papelera del chat cambian la demo de todos | Equipo | El README se lo dice a los jueces |
| 3 | Grabar con el guion 5 (`docs/GUION.md`, 2:00 con la plantilla de la mentoría): hook con pregunta y dato, "Construimos a Belita…", demo en tres momentos, MCP de Belo, qué sigue. La frase del equipo y el reparto entre los cinco ya están en el guion. Ensayar con cronómetro y grabar backup | P4 y quien grabe | Clips C0 a C4 y C6 marcados; corte final en 2:00 o menos |
| 4 | Revisar video y diapositivas: nada de "Laura" ni mujer como personaje; el agente se llama Belita | P4 | Aviso de abajo en [x] |
| 5 | Mirar en un celular real el inicio, `/chat`, `/reglas` y `/perfiles` (las capturas desde el navegador interno salieron con las animaciones congeladas) | Quien grabe | Se ven completas en 375 px |
| 6 | Renombrar `LAURA_PHONE`/`LAURA_EMAIL` a `FRANCISCO_*` en Vercel | Mateo | No es urgente: el código lee las viejas |
| 7 | Copia del documento maestro en claude.ai: la fuente de verdad ahora es `docs/DOCUMENTO-MAESTRO.md` (historia de Francisco remoto, D15 y D27) | Mateo | Actualizar el artifact o poner un aviso que mande al repo |
| 8 | Limpieza de Meta y Supabase (incluida la fila vieja `laura`) | Jose | A más tardar el 3 dic; pasos en el aviso de abajo |

**Revisión en celular (P3, 4:00 p.m.):** a 375 px `/panel` se salía de lado (409 px: la cuadrícula de las dos
columnas no tenía `grid-cols-1` y una fila larga de la bitácora la ensanchaba); en la barra de pestañas del celular
"Historial" quedaba cortado (ahora caben las cinco); y en `/historial` la línea de cada movimiento se cortaba justo
en la categoría y el origen (ahora pasa a una segunda línea). Lint, tipos, build y 1.345 pruebas en verde.

**Revisión final (P2, 3:00 p.m.):** `/historial` mostraba los cambios de pesos a dólares como "Cambio de dólares a pesos"
(con la misma cifra en las dos puntas) y los sumaba en "Cambiaste a pesos"; ahora cada uno lleva su dirección y la caja
solo cuenta lo que pasó a pesos. En un cambio de moneda, "Te quedarían $X en pesos" decía lo libre como si fuera todo
el saldo; ahora dice "libres, sin tocar tus sobres ni tu colchón". Las cuentas de envíos, saldo ocioso, redondeo y día
de pago llevan "$" ("$20.000 a Primo Pipe"); `/aprobar` dice "Enviar a Primo Pipe (@pipe123)"; la pestaña tiene el
ícono de Belita (antes el de Next). README, guion e inicio al día (Meta en el diagrama, más de 1.300 pruebas, el código
en `/aprobar` con "¿No tienes ese correo?"). Segunda parte: "Apartado por el agente" en `/resumen` cuenta lo que va a
los sobres (impuestos y ahorro del reparto, abonos a metas, saldo ocioso y redondeo), no los cambios de moneda; el pago
"Pago Northwind" llega de @northwind (el historial por persona lo cuenta); en la bitácora una propuesta rechazada dice
cuándo se propuso y una vencida cuándo venció; `/privacidad` y la papelera del chat avisan que con D29 la conversación
es de todos.

**Chat más natural y vaciar el chat (P2, D33):** el historial se entiende con frases libres ("dame la lista de usuarios
y movimientos pasados", "de quién he recibido plata") y la IA tiene la acción de historial; "borra el chat", "vaciar
chat" o la papelera del chat web vacían la conversación (no la plata ni las propuestas; con D29, para todos). 1.336 pruebas.

**Reproducibilidad para los jueces (P2):** README con "Para los jueces: qué pueden probar y cómo" (código en
/aprobar con "¿No tienes ese correo?…", facturas pegadas o en foto, WhatsApp en el video, token del MCP por issue,
qué hacer con una propuesta ajena en la demo compartida, qué pasa si se agota Gemini) y la nota de instalación
probada con un clon limpio. Los links privados de claude.ai en los docs quedaron marcados como internos.

**Historial por persona en el chat (P2, D32):** "¿a quién le he enviado plata?", "¿quién me ha enviado plata?" e
"historial de contactos" responden con lo enviado y lo recibido con cada persona en todo el historial (antes la primera
devolvía la lista de contactos y las otras no se entendían). "Mis contactos" sigue siendo la lista. 1.305 pruebas.

**Consultas del historial y pagos visibles en el resumen (P2, D32):** "¿qué pagos hiciste?", "mis movimientos" y
"¿cuánto le he enviado a mamá?" responden desde la tabla `movimientos`; "¿en qué he gastado?" suma aparte lo que pagó
el agente; al aprobar, el cierre dice "Quedó en tu historial y cuenta en tu resumen."; `/resumen` tiene la tarjeta
"Lo que movió el agente este mes". 1.304 pruebas en verde.

**Contactos y registro de lo que mueve el agente (P2, D30):** a quien el agente le paga queda en los contactos;
"mis contactos" y "¿cuál es el belotag de mamá?" responden con el último envío; cada movimiento del agente queda en
`movimientos` de Supabase con su nombre ("Envío a Mamá", "Pago de Internet") y los envíos cuentan como gasto en
`/resumen` (los cambios de moneda no). Se ve en `/historial` como "Lo movió el agente". 1.291 pruebas en verde.

**Ya resuelto esta tarde (P2, revisión de producción, commits `f29ff41` y `8d74ec4`):** meta Ahorro en USDT en
el panel y en la tarjeta de "saldo"; Belita en el chat, el inicio y el botón flotante; `/perfiles` (Cuidadoso,
Equilibrado, Ahorrador) y `/privacidad` con la barra; la alerta del dólar descuenta el reparto que espera
aprobación; "por qué" sin campos internos; "Te queda libre" vs "Saldo restante en cuenta" en las tarjetas; el
aviso "Dejé de lado la propuesta de…" sale siempre (también en la tarjeta del chat web); `/reglas` conserva lo
escrito si hay error; "Tu próximo pago" a $4.200 dice "unos $3.000.000"; la campana dice "Ver propuestas" o
"1 propuesta espera tu respuesta". Con D29, `/privacidad` explica que la conversación es común y oculta
"Descargar" y "Borrar mis datos".

## Cambio de personaje: Laura → Francisco (dom 29, 11:30 a.m., D27)

**Para el Claude de cada persona:** díselo a tu humano antes de su próxima tarea.

- El personaje ahora es **Francisco** en toda la app, las pruebas y los docs (commit 601bd21). Todo lo nuevo
  se escribe para él y en masculino. El agente se presenta como **Belita**.
- Hagan `git pull` antes de seguir: el cambio tocó 213 archivos. Si traen trabajo sin subir que nombra a Laura,
  cámbienlo a Francisco antes de subir.
- La demo de WhatsApp arranca de cero en la fila "francisco" de Supabase. `?modo=grabacion` sigue igual, pero
  quien ya lo tenía activo debe abrirlo otra vez. `/api/salud` ahora dice `"unFranciscoPorSesion"`.
- Clips ya grabados o diapositivas que digan "Laura" hay que rehacerlos (P4).
- Desde este pull, al abrir Claude Code en el repo un hook (`.claude/settings.json` → `scripts/claude-session-start.mjs`)
  le recuerda a cada Claude lo de Francisco y, si su copia va detrás de `origin/main`, le pide `git pull` como
  primer paso. `CLAUDE.md` no sirve para esto: está en el `.gitignore` y es de cada persona.

## Para quien arranca el dom 29 por la mañana (léelo primero)

**Para el Claude de cada persona:** resume esta sección a tu humano en cinco líneas antes de su primera
tarea, y después revisa "Avisos pendientes para el equipo" (más abajo) por si alguno le toca.

1. **Plazo.** Los organizadores movieron la entrega a las 5:00 p.m. por la demora del MCP. El
   congelamiento de las 2:00 a.m. se levantó y se siguió desarrollando hasta las 3:00 a.m. Sigue valiendo:
   todo a `main`, `npm run check` y `git pull` antes de subir, nada sin probar.
2. **Los primeros 5 minutos.** `git pull` → `npm run check` (deben pasar 903 pruebas o más; no cambió
   `package.json` esta noche, no hace falta `npm ci`) → abrir
   https://banca-agentica-sandy.vercel.app/api/salud: debe decir `"ok":true`, `"baseDeDatos":"ok"`, la
   versión del último commit y `"unFranciscoPorSesion":true`. Si algo falla, `/api/salud` dice qué.
3. **Qué cambió de madrugada (P2, 19 commits, todos en producción):** en `/reglas`, "Tu próximo pago" en
   vivo con aviso de topes, "¿Cuándo llegas a tu meta?", "Tus últimos cambios" con Deshacer; en
   `/perfiles`, proyección a 3, 6 y 12 meses y "Usar este perfil"; en `/metas`, "a tu ritmo llegas en N
   meses" y el Ahorro en dólares; en `/aprobar`, el código del correo simulado ya se lee en modo oscuro
   (antes no se veía), Cancelar pide confirmar y la cuenta se pone roja al final; en `/privacidad`,
   descargar y borrar mis datos; pantallas de error y 404 en español; `/api/salud`; el chat acepta 20
   mensajes por minuto por navegador; la barra de topes del panel ya cuenta el reparto del pago. Detalle
   abajo, en "Qué funciona hoy", y en `docs/MEJORAS-P2.md`. Lo de Mateo antes de la 1:13 a.m. (cerebro v2,
   recorrido guiado) está en sus secciones.
4. **Antes de grabar.** `/panel?modo=grabacion` → Reiniciar. En ese modo el navegador maneja el Francisco de
   WhatsApp: no usar "Usar este perfil" en `/perfiles`. Si el recorrido guiado manda más de 20 mensajes en
   un minuto desde el mismo navegador, el chat responde "Vas muy rápido" (subir `CHAT_LIMIT` en
   `src/lib/channels/rate-limit.ts` si molesta).
5. **Lo que falta y solo puede hacer una persona:** la lista de Mateo (clip real de Belo, WhatsApp en el
   teléfono, grabar, enviar) y los avisos sin marcar de abajo. Lo más importante: `BELO_MCP_TOKEN` en Vercel
   y decidir si los avisos de WhatsApp salen por Meta o por Twilio.

## Historial de pagos en Supabase (dom 29 nov, mañana; P3, rama `Alpha1.0`, D26)
Migración `007_historial_pagos.sql` ya corrida en el Supabase del proyecto: tablas `movimientos` (historial
de pagos: ejemplo de 2026, Belo simulado y operaciones del agente, en su moneda y en pesos), `operaciones_agente`
(bitácora) y `metas`, una por demo (`demo_key` = la fila de `demo_state`). Se ponen al día cada vez que la demo
se guarda; `/resumen` y `/historial` leen de ahí y `/historial` trae "Historial de pagos" con su CSV
(`/api/historial/pagos`). Para usar Supabase en local: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` y
`DEMO_PER_SESSION=1` en `.env.local` (README, "Conectar Supabase en local"). En Vercel no hace falta nada nuevo:
ya tiene esas variables.

Probado en localhost contra el Supabase real, revisando las filas en el editor SQL. Pago de USD 1.800 →
"sí, adelante" → aprobación → gasto simulado. La sesión quedó con 284 movimientos de ejemplo, 5 reales
(incluida la conversión aprobada por el agente), la operación `income_split` como hecha y las metas con sus
saldos. Reiniciar dejó solo los 2 movimientos iniciales, sin operaciones y con las metas al inicio. La prueba
encontró un error del chat: si una consulta periódica tardaba más de 3 s, la siguiente salía antes de que
volviera y la tarjeta de propuesta se pintaba dos veces. Corregido: una consulta a la vez y sin repetir ids.

## Rama `Alpha1.0`: todo junto y probado en localhost (dom 29 nov, madrugada; P3)
`main` (`cd47d66`) + resumen del año (`feat/dashboard-resumen`) + facturas por foto (`feat/facturas-por-foto`).
1.026 pruebas en verde, lint, tipos y build. Recorrido completo en el navegador: Reiniciar, pago de USD 1.800
→ propuesta → "sí, adelante" → `/aprobar` (código malo rechazado, el bueno pegado con espacio aprueba) → alerta
del dólar a $4.200 ($925.050) → "dale"; los comandos del chat (saldo, menú, ayuda, por qué, metas, resumen,
dólar, ¿me alcanza?, pagos, recordatorio, envío, dividir, cambiar dólares, apartar para una meta, reglas,
ahorrar más, saludo y texto sin sentido); Después y No, gracias; reloj +24 h (recordatorio del internet);
gasto simulado y Rechazar; las 3 facturas de ejemplo del panel; crear meta y sus errores; Reglas con choque de
campos, guardar y Deshacer; Perfiles con "Usar este perfil" y Deshacer; Historial con filtros y CSV; Resumen con
el gasto simulado y las dos descargas; Privacidad (descargar y borrar mis datos); 404; las 10 pantallas a 375 px
sin desbordes; consola y servidor sin errores.

Errores encontrados y corregidos:
1. **Factura pegada en el chat:** el campo de una línea borraba los saltos de línea ("Cuenta de cobroConexión…")
   y la factura no se reconocía. Ahora el texto pegado de varias líneas se manda tal cual, y `/api/chat` acepta
   hasta 4.000 caracteres si el mensaje trae saltos de línea (una línea sigue con tope de 500).
2. **Tarjeta de saldo:** la meta Ahorro (en dólares) salía como "$460 de $5.000". Ahora usa la moneda de la meta.
3. **"Quiero ahorrar para un viaje de 2 millones"** (botón del chat) respondía solo "Ya tienes una meta que se
   llama Viaje." Ahora dice cuánto lleva y cómo abonarle.
4. **Crear meta:** el error decía "sin puntos ni comas" aunque "3.500.000" sí se acepta. Ahora da un ejemplo.

## Plantilla del usuario, categorías editables y pase de diseño (dom 29 nov, mañana; P3, rama `feat/resumen-plantilla`)
**Descargar Excel** ahora entrega la plantilla `Resumen.xlsx` del usuario, igual en todo (7 hojas, 7 gráficas,
estilos, tablas y fórmulas SUMIFS), solo con los datos de Francisco: sus 12 categorías en los encabezados, meses,
semanas (de lunes a domingo; la plantilla traía días seguidos), las hojas Gastos e Ingresos y "Esperado mensual"
(el presupuesto de cada categoría o su promedio). Cada fórmula guarda su valor ya calculado. **Descargar PDF**
es ese mismo Excel convertido: las 7 hojas con sus colores y formatos y sus gráficas (15 páginas). En
`/resumen` hay una sección **Tus categorías** para crear, renombrar, cambiar color, palabras clave y
presupuesto, o borrar (con confirmación), y cada movimiento se puede pasar a otra categoría. El chat entiende
"mis categorías", "¿cuánto gasté en comida?", "crea la categoría Mascotas con veterinaria", "renombra Comida a
Mercado", "pon Netflix en Servicios", "presupuesto de comida 1.200.000" y "borra la categoría X". Diseño (D25,
`docs/PLAN-DISENO.md`): burbuja en vez del destello, saludo según la hora, franja de campaña en el inicio,
movimiento más rápido y estados de carga y error en `/resumen`. Probado en el navegador en escritorio y 375 px.
Las skills descargadas están en `skills-diseno/`, fuera del repo.

## Datos de ejemplo de Francisco, historial completo y topes en `/reglas` (dom 29 nov, mañana; P3, D28)
El historial de ejemplo de 2026 ahora cuenta la historia de Francisco: Northwind le paga en dólares (USDT) cada 27 y
él cambia casi todo a pesos y manda lo que sobra a su cuenta de Bancolombia; Estudio Norte le paga proyectos en
pesos; le paga a Daniel (@daniel-apto) el arriendo de $1.100.000 el 1 y la administración el 28; el internet de
Conexión Hogar vence el 30; Cartagena en julio y la renta de la DIAN en agosto, los dos meses en que más se pasa
del presupuesto. El movimiento del mock del 28 nov ahora es "Administración y servicios del apto" a @daniel-apto
(antes "Arriendo habitación"; mismo monto, el guion no cambia), así noviembre suma $1.450.000 en Casa, justo su
tope. `/historial` → **Historial de pagos** muestra todo, mes a mes (con lo que entró, lo gastado, lo cambiado a
pesos y lo enviado a su otra cuenta) y por tipo, con la misma categoría del resumen. `/reglas` → **Tu resumen**:
topes por categoría en un solo formulario (avisa si suman más que los pesos para el mes) y el editor de
categorías. En Supabase, cada demo borra el ejemplo viejo y siembra el nuevo la primera vez que abre el resumen o
el historial. Ojo: una sesión que ya tenía la demo guardada sigue con "Arriendo habitación" hasta pulsar Reiniciar.


## Resumen del año en `/resumen` (dom 29 nov, madrugada; P3, rama `feat/dashboard-resumen`)
Nueva pestaña **Resumen** en la barra (D23), como `Resumen.xlsx`: balance del año y tasa de ahorro, ingresos,
gastos, lo apartado por el agente y meses sobre el presupuesto (las cifras cuentan hacia arriba al abrir).
Pestañas Mensual (barras por categoría con la línea del presupuesto y una dona del año), Semanal (las 48
semanas), Ingresos (por fuente) y Presupuesto (cuánto queda este mes y por día), cada una con su tabla y fila
de totales, más los últimos movimientos. Hasta el 27 nov es un historial de ejemplo marcado como tal; lo del
Belo simulado lleva la etiqueta Demo y aparece al momento (por ejemplo, un gasto simulado en el panel).
**Descargar Excel** trae 6 hojas (Indicadores, Resumen Mensual, Semanal, Ingresos, Presupuesto y Movimientos)
con fórmulas SUM; **Descargar PDF** trae portada con gráficas y las tablas en 6 páginas. Sin dependencias
nuevas. Probado en el navegador en escritorio y a 375 px. Ese movimiento de $350.000 del mock ahora es la
administración del apto (D28), no un segundo arriendo.


## Pulido de interfaz para la demo (dom 29 nov, madrugada; para Daniel)
Solo presentación, sin cambiar textos del agente ni la lógica. En el chat, la lista baja sola al último
mensaje sin mover la página, en el celular ocupa la pantalla, el campo no se corta (Enviar queda como
ícono) y el teclado achica la pantalla en vez de taparla. "Escribiendo…" ahora es una burbuja con tres
puntos. Los botones Sí, adelante / Después / No, gracias quedan más grandes y salen también debajo de un
mensaje de texto que pida esa respuesta sin traer tarjeta. La tarjeta de la alerta del dólar vuelve a
mostrar la línea de "recibes $925.050". En `/aprobar` las seis casillas caben en 375 px, el correo
simulado va antes del código, el código pegado o escrito rápido se reparte solo y al aprobar el título
cambia a "Operación aprobada" con Volver al chat como botón principal. En el celular hay una fila con
Panel, Metas, Reglas e Historial debajo de la barra, y el botón flotante del chat queda solo con el ícono.
Foco visible con teclado en enlaces y botones. ~~Pendiente que vio el recorrido y no es de interfaz: en la
alerta del dólar `/aprobar` muestra "Sobre: Ahorro" aunque lo que se cambia son dólares libres.~~ Resuelto
(Mateo, dom 29 00:45, `showsEnvelope` en `src/app/aprobar/[ref]/view.ts`; verificado por P2 a las 2:40 a.m.).

## Avisos pendientes para el equipo (revisión de P2, dom 29 madrugada)

**Para el Claude de cada persona:** al empezar una sesión, revisa esta lista. Si un aviso le toca a la
persona con la que trabajas, recuérdaselo antes de su tarea. Cuando alguien lo resuelva, márcalo `[x]`
con la hora y quién, en el mismo commit. No lo borres: así queda el registro.

- [ ] **Renombrar en Vercel `LAURA_PHONE` → `FRANCISCO_PHONE` y `LAURA_EMAIL` → `FRANCISCO_EMAIL`** (P1 Mateo, D27).
  No es urgente: el código lee las viejas si faltan las nuevas. Después de renombrarlas, quitar el respaldo de
  `src/lib/channels/linked.ts`.
- [ ] **Código de aprobación por correo** (P1 Mateo en Vercel, P3 Wilson en Apps Script). Para que el código del
  Francisco de WhatsApp llegue al correo en vez de verse en `/aprobar`: Wilson publica `scripts/gmail-facturas.gs`
  como aplicación web y pasa la URL `/exec`; Mateo pone en Vercel `APPROVAL_MAIL_URL` (esa URL) y `APPROVAL_EMAIL_TO`
  (el correo que recibe el código) y hace Redeploy. Sin ellas todo sigue igual (código en pantalla). Cómo comprobar:
  por WhatsApp "mándale 50 mil a mamá" → "dale": el chat dice "Te mandé el código de aprobación a fr***@…".
- [ ] **Revisar el video y las diapositivas** (P4, D27): nada debe decir "Laura" ni mostrar a una mujer como el personaje.

- [ ] **`BELO_MCP_TOKEN` en Vercel** (P1 Mateo). `/api/belo-mcp` sigue abierta: cualquiera puede crear
  operaciones sobre el Francisco de WhatsApp. La app no usa esa ruta (va por memoria), así que poner el token
  no cambia nada de la demo. Si los organizadores se conectan por MCP, el token se les pasa por el canal
  privado de la entrega, nunca en el repo. Cómo comprobar: un POST sin `Authorization` a `/api/belo-mcp`
  debe responder 401.
- [x] **WhatsApp por Meta funciona** (resuelto dom 29 ~10:40 a.m., Jose, Mateo y Wilson; Wilson recibió
  respuesta en el +1 555 146 5989). `/api/salud` dice `"whatsapp":"meta"`. Lo que fallaba, en orden (sirve
  si vuelve a fallar; los logs de Vercel filtrando `whatsapp-meta` dicen cuál es):
  1. `WHATSAPP_PROVIDER` no estaba en `meta` (los avisos salían por Twilio).
  2. La cuenta de WhatsApp de prueba no estaba conectada a la app: Meta le entregaba los mensajes a su app
     interna. Se arregló con `POST /29239841672293587/subscribed_apps` (Graph API Explorer). Síntoma: ningún
     POST a `/api/whatsapp-meta` en los logs.
  3. Token vencido: "Meta respondió 401 (código 190)". Se reemplazó por un token de usuario del sistema
     (`agente-ahorro-bot`, vence en 60 días, a fines de enero de 2027) en `META_WA_TOKEN`.
  4. Permisos del usuario del sistema: Meta separa la "Cuenta de WhatsApp" (el número) de la "Cuenta de
     mensajes" (`29239841672293587`, la que envía). Errores "(#10) Viewer cannot access the provided Paid
     Message Account" y "(#10) You do not have WhatsApp granular permission for sending messages": se le
     asignó la cuenta de mensajes con acceso total.
  Solo responde al número de Wilson (`FRANCISCO_PHONE`) y a los destinatarios registrados en Meta. Para los
  jurados, el chat web (ver README, "WhatsApp o chat web").
- [x] **Barra de topes del panel** (resuelto por P2, dom 29 2:45 a.m., con permiso de Jose; avisar al dueño
  de `src/app/panel`). `capsUsage` en `src/app/panel/overview.ts` solo sumaba operaciones en pesos: tras
  aprobar el reparto del pago ($3.000.000) la barra marcaba $0. Ahora cuenta el equivalente en pesos
  (`copValue`), igual que el orquestador. Prueba: `src/e2e/topes-panel.test.ts`; en el panel local marca
  $3.000.000 / $8.000.000 (38%).
- [x] **README** (revisado por P2, dom 29 nov, 1:40 p.m.: rutas al día y la parte de "WhatsApp o chat web" corregida para D29). P2 agregó líneas en la tabla de rutas (`/reglas`, `/perfiles`, `/privacidad`,
  `/api/chat`, `/api/belo-mcp`, `/api/mis-datos`, `/api/salud`). Revisar la redacción.
- [ ] **Cambios de P2 en archivos de Daniel** (Daniel, para saberlo). Con permiso de Jose: `capsUsage` en
  `src/app/panel/overview.ts` (la barra de topes) y `src/app/metas/page.tsx` ("a tu ritmo llegas en…" y
  el Ahorro en dólares). Tus pruebas siguen pasando. Márcalo cuando lo hayas visto.
- [x] **Botones sin nombre en el chat** (revisado por P2, dom 29 nov, 1:40 p.m.: en producción ningún botón ni link de
  `/chat` queda sin nombre). Cuatro botones de `src/app/chat/ChatClient.tsx` no
  tienen nombre para lectores de pantalla (`aria-label`).
- [ ] **"Usar este perfil" en modo grabación** (quien grabe). En `/panel?modo=grabacion`, ese botón de
  `/perfiles` cambia las reglas del Francisco de WhatsApp. Se deshace con "Deshacer" en `/reglas`, pero mejor
  no tocarlo mientras se graba.
- [ ] **Cuenta regresiva de `/aprobar`** (para saberlo, no hay que arreglarlo). El vencimiento lo decide el
  reloj de la demo, que no corre solo; la cuenta corre en tiempo real. Al llegar a "vencido" la operación
  todavía se puede aprobar, salvo que se adelante el reloj desde el panel.
- [ ] **Limpieza después del evento** (Jose, a más tardar el 3 dic, o al final de la fase en que quede el
  equipo; `/privacidad` lo promete y si se extiende hay que actualizar ahí la fecha antes de que venza):
  1. En Meta Business Suite → Usuarios del sistema: revocar los tokens de `agente-ahorro-bot` y borrarlo.
  2. Desconectar la cuenta de WhatsApp de la app (`DELETE /29239841672293587/subscribed_apps`), o dejar que
     se vaya al borrar la app.
  3. Despublicar y borrar la app de Meta "Agente de ahorro"; quitar WhatsApp del portafolio "Prueba
     Hackathon Agente Ahorro" y borrarlo (Meta tarda unas 24 h).
  4. Regenerar el App Secret si la app sigue viva (pasó por un chat).
  5. Borrar los datos de la demo en Supabase (`demo_state`, incluida la fila vieja "laura" que dejó de usarse con D27) y, si se quiere, las variables `META_*` y
     `TWILIO_*` de Vercel.

## Lo que solo puede hacer Mateo (dom 29; entrega aplazada a las 5:00 p.m., enviamos a las 4:00 p.m.)

Todo lo demás está en `main`, desplegado y probado en producción (cerebro v2, recorrido guiado, revisión
de código con 10 errores corregidos; 782 pruebas a la 1:13 a.m., 903 a las 2:55 a.m. con las mejoras de
P2). Falta lo que necesita una persona (la entrega pasó a las 5:00 p.m.):

1. **Clip real de Belo** (`docs/CLIP-BELO.md`): la transferencia de 1.000 COLt con Claude Desktop y el
   código del correo. Es lo único que demuestra Belo real.
2. ~~**WhatsApp en el teléfono**~~ Hecho: responde por Meta en el teléfono de Wilson (+1 555 146 5989).
   Para los avisos del agente en el video: `/panel?modo=grabacion` maneja el mismo Francisco que ese WhatsApp.
3. **Grabar y editar el video** con `docs/GUION.md` v2 (las cifras de la tabla son las que da la demo).
   Antes de grabar: `/panel?modo=grabacion` → Reiniciar.
4. ~~Decidir qué dice Daniel en cámara~~ Hecho: en el guion de 2:00 narra el dólar y "como a un amigo" (1:05-1:30).
5. **Enviar en HackRadar** con el link de la demo, el repo y el video.

## Sprint Goal actual
S2: el día de Francisco corre por WhatsApp: saldo, saldo ocioso con aprobación, redondeo, "¿me alcanza?"
y metas. Depende de que estén las variables de Twilio en Vercel (P3).

**S1 cumplido en la web.** Saldo ocioso de punta a punta en local y en Vercel: propuesta, "1",
aprobación en `/aprobar` con código, resultado y meta avanzando. WhatsApp sin probar en el teléfono.

**S0 cumplido.** En Vercel, "saldo" en `/api/chat` responde $1.450.000 y 120,50 USDT, y `/`, `/chat`
y `/panel` cargan (probado sáb 3:00 p.m.).

## Rama `integracion-diseno` (P3, todavía sin unir a `main`)
Une el rediseño visual y los extras de interfaz de P3 con `main` hasta el commit 42e6e07 (D15 a D17).
**590 pruebas en verde, lint y tipos limpios**, y recorrido en local el guion nuevo: Reiniciar → ingreso de
USD 1.800 → propuesta en el chat con tarjeta → "sí, adelante" → `/aprobar` en dólares con código →
aprobada. Respaldos antes de unir: etiquetas `respaldo/*`. Para volver atrás: `git switch main`.
- Estilo de `Mockups estilo/` con la identidad de belo.app/co (D18) en inicio, panel, chat, `/aprobar`,
  `/reglas` e `/historial`, sobre la lógica de D15 a D17 sin cambiarla. `/perfiles` (P2) sigue con su estilo simple.
- Metas nuevas con fecha y aporte semanal sugerido, y mover de un sobre a una meta (virtual, sin Belo).
- `/historial` con filtros y exportar CSV; Rechazar en la bitácora; campana con las propuestas pendientes.
- `/aprobar`: Reenviar código (máximo 3, el anterior deja de servir) y Cancelar operación. **Cambia el
  contrato** (`awaiting_approval → rejected`): falta el issue con etiqueta `contrato` para P1.
- Chat web con tarjetas (saldo, propuesta, aprobación, aviso de vencimiento); el texto de WhatsApp no
  cambia. Comando "reglas" con las frases de `describeRules`. Facturas pegadas en el chat (#20).
- Voz en el chat web (Web Speech API, gratis): dictar sin enviar solo y leer en voz alta con la mejor voz
  en español, cifras dichas en palabras y velocidad ajustable. El código de aprobación nunca va por voz.
  En el equipo de Daniel no hay voz de es-CO instalada; con una voz colombiana del sistema o en Edge se usa sola.
- `/reglas` (P2) conserva su lógica y textos; se le suman los campos de saldo ocioso y redondeo (apagados) y el
  estilo Belo. No hay interruptor de pausa de reglas (D17).
- Ajustes de diseño del 28 nov, 11:30 p.m.: Metas pasa a su propia página (`/metas`) y el panel deja un resumen;
  se quitó el rótulo "Modo demostración"; los controles del panel quedan en tres tarjetas (reloj, simular un
  movimiento, dólar); el chat tiene botón propio en la barra y un botón flotante "Hablar con el agente" en todas
  las pantallas menos `/chat` y `/aprobar`.
- Animaciones suaves solo con CSS (entrada de títulos y tarjetas, barras que se llenan, brillo del encabezado, mensajes del chat, botón flotante); se apagan si el sistema pide menos movimiento.
- Se quitaron la proyección de saldo ocioso y el texto de esa historia del panel (regla apagada por D15).
- Pendiente antes de unir a `main`: avisar a P1 (contratos), P2 (`orchestrator`, `/reglas`, `lib/rules`) y P4
  (`/panel`, `/aprobar`, `docs/ESTADO.md`); probar con Supabase real y `DEMO_PER_SESSION=1`.

## Facturas por foto en el chat web (P3, rama `feat/facturas-por-foto`, D22)
En el chat, el botón 📷 abre "Tomar foto" (cámara del celular) o "Elegir de la galería"; también se puede pegar o
arrastrar la imagen. La foto se achica en el navegador, se ve en la conversación y la lee Gemini en
`/api/chat/foto`: transcribe la factura y esa transcripción pasa por los mismos guardianes que el texto pegado.
Responde con una tarjeta de factura (emisor, total, belotag, fecha, alertas) y, si todo coincide, la propuesta de
pago con sus botones. Sin IA, foto borrosa o que no es factura: un mensaje claro que siempre deja pegar el texto.
832 pruebas en verde, lint, tipos y `next build`. Probado con 20 fotos reales (carpeta Sample_facturas, que no se
sube): distingue comprobantes ya pagados de cuentas por pagar, lee montos con punto o coma de miles y el "valor en
letras", y no inventa quién cobra. Detalle en `docs/PRUEBAS.md`. Probado en local (escritorio y 375 px) hasta el
mensaje de "IA no activa" y la tarjeta de factura; **falta probar la lectura real con la llave de Gemini** (en
Vercel o con `LLM_PROVIDER=gemini` en `.env.local`). Por WhatsApp las fotos todavía no se leen.

## Modo oscuro como belo.app (P3, dom 29 nov, D21)
Toda la app pasó al modo oscuro de belo.app/co, con su paleta medida (fondo #0F0F0F, tarjetas #1A1A1A, texto
#BDBDBD/#E8E8E8, morado #5818D7 solo en insignias y botones) y sus fuentes (Inter, Sofia Sans Extra Condensed,
Fragment Mono). `/perfiles` (P2) usa sus propias variantes oscuras. Revisado en local en todas las pantallas.

## Pruebas (P3, dom 29 nov)
759 pruebas en 75 archivos al unir con `main` (431f272), lint, tipos y `next build` en verde (antes 590). Se agregaron pruebas a los webhooks
de WhatsApp, `/api/chat`, `/api/historial`, las acciones de `/aprobar`, `/panel` y `/reglas`, las utilidades de
dinero y tiempo, y la lógica de las pantallas. Encontraron y se corrigió un error en la firma de Twilio detrás de
un túnel. Detalle, cómo correrlas y qué falta: `docs/PRUEBAS.md`.

## Qué funciona hoy (en `main`, 379 pruebas en verde)
- Esqueleto Next.js desplegado en Vercel (H-01, P1).
- `BeloMock` con saldos, movimientos, preview, aprobación con código y estado de la operación. Tasa
  inicial 1 USDT = 4.000 COLt, que el panel puede mover (D15), sin comisión (H-02, P1; issue #6 cerrado).
- D15 fase 1 (P1): el dólar se mueve desde el panel y Francisco tiene arriendo e internet como pagos fijos.
- Belo simulado por MCP (D14, P1): el simulador se expone con las herramientas de Belo
  (`belo_get_balances`, `belo_preview_transfer`, `belo_confirm_transfer`…) y la app lo usa con `BELO_MODE=mcp`.
  También está en `/api/belo-mcp` para cualquier cliente MCP.
- Francisco puede responder con palabras: "sí, adelante", "después" o "no, gracias" (P1).
- Tablas en Supabase y `npm run seed` con los datos de Francisco (H-51, P1). Supabase devuelve los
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
- Del vigía a Francisco (issue #9, P2): al simular o adelantar el reloj desde el panel, el pipeline crea
  la propuesta y la anuncia. Probado en local: +4 h → propuesta de saldo ocioso de $575.000 a USDT;
  "1" en el chat responde con el link de `/aprobar` (pantalla tipo Belo con código, P2).
- Bitácora en el panel (H-24, P4): cada propuesta con su regla, monto, cuenta, saldo final, vencimiento
  y estado. Probado en local: pasa de "Propuesta" a "Esperando aprobación" tras el "1". Usa `listLog` del orquestador
  (issue #13, P2): todas las propuestas con su operación en Belo.
- Reiniciar del panel también borra la conversación y los avisos del chat, y el chat lo detecta solo
  sin recargar; la conversación sobrevive a recargar `/chat` (#16, P3 y P4).
- Panel con estado compartido en Supabase (`withDemoState`, D11, issue #12). En local sin llaves
  sigue en memoria. Probado en Vercel: la propuesta se mantiene en 8 recargas seguidas.
- Dividir la cuenta y "mándale X a mamá" por belotag, en el motor y en el chat (H-36, P2 y P3).
- Comando "metas" con el avance de cada sobre (H-13, P2 y P3), regla de quincena al llegar un ingreso
  (H-12, P2), vencimiento a los 15 min con aviso a los 10 (H-22, P2) y comparador COLt vs USDT en
  cada propuesta (H-14, P2).
- Prueba del guion de punta a punta en `src/e2e/guion.test.ts` (C1 a C3 y Reiniciar, con las cifras
  del video).
- Facturas (H-40 y H-41, P4): en `/panel` → "Probar una factura" se pega una cuenta de cobro y el
  agente lee emisor, total, belotag y fecha (reglas fijas; IA validada si hace falta) y avisa si sube
  más de 20% o pide otro belotag. Probado en local con los tres ejemplos y con una instrucción
  escondida (no la obedece). Con un emisor nuevo pide confirmar el belotag y `safeToPay` es false, para
  que el chat no proponga pagar solo. Falta que el chat la reconozca (issue #20, P3).
- README con qué hace, cómo correrlo, rutas (incluidas `/aprobar` y `/api/belo-mcp`), variables, arquitectura y link de la demo (H-52, P4). Resumen ejecutivo en `docs/RESUMEN-EJECUTIVO.md`.
- "Tus reglas" en `/reglas` (H-70, P2, D17): qué revisa, qué propone, qué siempre pregunta y qué no
  hace el agente, con los números de las reglas de D15 (reparto 15% y 20%, $3.000.000 al mes, dólar 3%
  sobre el promedio, pagos fijos, topes de $8.000.000 y $15.000.000). Solo lectura; lee de `franciscoRules`,
  `franciscoBills` y `getFxRate`. Probado en local a 375 px. Enlazada desde la página de inicio y en el README (P4); en el video sale como toma C0 sobre el bloque 0:15-0:35.
- Reglas editables en `/reglas` (H-71, P2): colchón, reparto, alerta del dólar y topes, validados y
  guardados por sesión (D16). El orquestador ya los usa (`franciscoRules` → `src/lib/rules/store.ts`) y
  Reiniciar los vuelve al seed. Probado en local: un tope diario mayor que el mensual se rechaza; ahorro
  25% y tope de $2.000.000 se guardan y se ven arriba; Reiniciar vuelve a 20% y $8.000.000. En el chat
  (P2 tocó `src/lib/agent/index.ts` y `router.ts` de P3, con su aviso): "¿me alcanza?" usa el colchón
  editado (probado en local: con $500.000 responde "te quedan $670.000 por encima de tu colchón de
  $500.000") y "deja siempre 300 mil" lo guarda cuando la IA está activa (sin IA esa frase no la
  reconocen las regex; el colchón se cambia en `/reglas`). `/reglas` también lista los recordatorios creados desde el chat.
- Comparador de perfiles en `/perfiles` (H-72, P2): el día del guion v2 (pago de USD 1.800 a $4.000 y
  dólar a $4.200) con tres configuraciones de las mismas reglas. Equilibrado = el Francisco del guion
  (USD 270/360/750 → $3.000.000; alerta USD 220,25 → $925.050; prueba que lo compara). Cuidadoso: el
  tope frena el reparto y no recibe aviso del dólar. Ahorrador: 40% de ahorro y alerta más chica. Usa
  el motor real en memoria: no guarda nada ni toca la demo. Probado en local en computador y a 375 px.
  Enlazada desde la página de inicio y en el README (P4). No entra al video: se lee mejor con calma.
- Pruebas de propiedades del dinero (H-73, P2) en `src/lib/engine/dinero.property.test.ts`, con
  `fast-check`: 1.500 casos al azar por propiedad comprueban que los topes nunca se pasan (lo recortado
  vuelve al saldo; en dólares no se recorta), que el reparto del pago suma exacto al centavo y nunca
  cambia más de lo que hay, que la alerta del dólar no toca lo apartado en sobres, que el colchón nunca
  se toca y que dividir la cuenta cubre el total. Corren en `npm test` en menos de 1 s.
- Mejoras de P2 del dom 29 de madrugada (`docs/MEJORAS-P2.md`), probadas en producción:
  - "¿Cuándo llegas a tu meta?" en `/reglas`: mientras Francisco escribe el % de ahorro, antes de guardar,
    dice en cuántos meses llega a su meta Ahorro y en qué mes (20 % → 14 meses, enero de 2028; 30 % → 10
    meses). Función pura `src/lib/engine/goal-eta.ts`, con pruebas de propiedades.
  - Proyección a 3, 6 y 12 meses en `/perfiles`: repite cada mes el reparto que propone el motor.
    Equilibrado llega a la meta en enero de 2028, Ahorrador en junio de 2027; Cuidadoso no aparta nada
    porque su tope frena el reparto.
  - `/aprobar`: el código del correo simulado no se leía en modo oscuro (texto claro sobre fondo blanco).
    Arreglado. `/reglas` dice "Guardando…" mientras guarda.
  - Seguridad: `/api/chat` acepta máximo 20 mensajes por minuto por navegador (responde 429) para que
    nadie gaste la cuota de Gemini con un script; `/api/belo-mcp` compara el token en tiempo constante.
  - `/aprobar`: "Cancelar operación" pide confirmar ("Sí, cancelar" / "No", con el foco en "No"), y la
    cuenta regresiva se pone en rojo en los últimos 2 minutos y avisa al lector de pantalla.
  - Pantallas propias de error (`src/app/error.tsx`, `global-error.tsx`) y de página no encontrada
    (`not-found.tsx`), en español: "Algo falló, no se movió nada de tu plata", con reintentar y el código
    del error para buscarlo en Vercel.
  - `/reglas`: "Tu próximo pago" muestra en vivo qué propondría el agente con lo que Francisco escribe (mismas
    funciones del motor) y avisa en rojo si un tope frenaría el reparto. "Tus últimos cambios" registra
    cada cambio de reglas (web o chat) con el antes y el después, y "Deshacer" revierte el último.
  - `/perfiles`: "Usar este perfil" copia los números del perfil a las reglas (queda en el historial y se
    puede deshacer).
  - `/api/salud`: en un segundo dice si Supabase responde, si la IA y WhatsApp están configurados, qué
    commit está desplegado y si hay un Francisco por sesión. Nunca muestra llaves. Probado en producción.
  - Prueba de punta a punta `src/e2e/sesiones.test.ts`: dos jurados a la vez, cada uno con su Francisco, no
    ven, aprueban, cambian ni reinician lo del otro.
  - `/privacidad`: "Descargar mis datos" (JSON de la sesión, sin códigos de aprobación) y "Borrar mis
    datos" (con confirmación), para ejercer los derechos de la Ley 1581 desde la app. Solo con el Francisco
    propia de cada navegador: en modo grabación o sin sesión propia responde 403.
  - `/metas`: "A tu ritmo de los últimos 30 días ($200.000 al mes) llegas en 10 meses" en cada meta que
    recibió abonos (`goalEtaFromPace` y `goalDeposits` en `src/lib/engine/goal-eta.ts`, que leen la
    bitácora con la misma regla con la que el orquestador abona; prueba `src/e2e/metas-ritmo.test.ts`).
    Además la meta Ahorro se muestra en dólares (antes salía "$100 / $5.000" como si fueran pesos).
  - `/reglas`: Deshacer queda registrado en "Tus últimos cambios" ("Deshiciste") y el cambio deshecho se
    marca; deshacer otra vez toma el cambio anterior.
- Sobres contra el saldo (#21 y #22, P4 con aviso a P2 y P3, dom 29): las metas nunca muestran más de lo
  que hay en Belo (con un gasto de $1.200.000, Viaje muestra $250.000 y "gastaste $680.000 de lo que tenías
  apartado aquí"); "saldo" dice cuánto está en sobres y cuánto está libre; "¿me alcanza?" avisa si el gasto
  toca plata de los sobres. La cifra de C4 del guion ($4.795.050) no cambia; C1 ahora muestra lo apartado.

## En curso
| Quién | Qué |
|---|---|
| P1 Mateo | H-04 clip real en Belo; `BELO_MCP_TOKEN` en Vercel |
| P2 Motor (Jose) | H-70 a H-73 hechas (D17). Dom 29 de madrugada: 19 commits de mejoras y arreglos, todos en `main` (ver "Para quien arranca" y `docs/MEJORAS-P2.md`). Pendiente: limpieza de Meta y Supabase el 1 dic. Nada en curso |
| P3 Conversación | Variables de Twilio y Gemini en Vercel, probar WhatsApp en el teléfono; H-34 intérprete IA; #5; **integrar la rama `integracion-diseno` (rediseño, tarjetas y voz del chat) a `main`** |
| P4 Panel y pitch | Guion (falta el rol de Daniel y pasarlo por humanizer); README final; facturas en el chat con P3 (#20) |

## Roto o bloqueado
- **Cerebro v2 del chat (Mateo, dom 29 madrugada, D20).** El agente ya no cae en "no te entendí" con
  frases normales: dólar, ahorrar más, cambiar reglas, metas nuevas con plan, abonos, cambiar dólares
  a pesos (y al revés), gastos, pagos, recordatorios, seguridad (nunca contraseñas) y respaldo amable si
  Gemini falla. Probado en producción con Gemini. Gemini gratis a veces tarda o responde 503: el plazo
  subió a 9 s con reintentos. Recorrido guiado desde el chat: `src/app/chat/demo-actions.ts`.
- **Rediseño D15 (Mateo): fases 1 a 6 en `main`** (la 6: resumen quincenal). Fases 1 a 5 (la 5: conversación tipo amigo con
  Gemini y barandales; **falta probarla con la llave real**, solo está probada con una IA falsa) (la 4: un día antes de que venza el
  internet o el arriendo, el agente lo recuerda y propone pagarlo): el dólar se mueve desde el panel; al
  llegar un pago en USDT, el agente propone repartirlo (15% impuestos y 20% ahorro en dólares, $3.000.000
  a pesos para el mes y el resto libre en dólares), y si el dólar pasa 3% sobre el promedio propone
  cambiar la mitad de lo libre. Francisco aprueba con "sí, adelante". Si el dólar se mueve entre la
  propuesta y el "sí", Belo cotiza con la tasa nueva: la pantalla de aprobación debería mostrarla. El saldo ocioso cada 4 h y el redondeo quedaron
  apagados. `docs/GUION.md` va en la versión 2 con la historia nueva y las cifras que comprueba
  `src/e2e/guion.test.ts`.
- **Regla para probar (Mateo): en producción solo maneja la demo quien va a grabar; el
  resto prueba en local.** El estado de la demo vive en Supabase (D11) y se comparte entre el panel,
  el chat y `/aprobar`, así que dos personas a la vez se pisan (a las 3:30 p.m. un "1" de P4 no
  encontró propuesta porque otra persona ya había respondido). Antes de grabar: Reiniciar.
  **Ojo:** probar en local solo aísla si tu `.env.local` no tiene `SUPABASE_URL` ni
  `SUPABASE_SERVICE_ROLE_KEY`. Con esas llaves, `npm run dev` lee y escribe la misma fila
  `demo_state` que producción. Para probar en local, déjalas vacías.
  **En camino (D16, P4, por confirmar con Mateo):** un Francisco por sesión. Ya está el código (cookie
  `demo_session`, una fila de `demo_state` por navegador) y probado en local con dos sesiones que no se
  ven entre sí. Para activarlo en Vercel, Mateo corre la migración `003_demo_state_por_sesion.sql` en
  Supabase y pone `DEMO_PER_SESSION=1`. WhatsApp sigue en la fila `francisco`: quien graba abre
  `/panel?modo=grabacion` y ese navegador (panel, chat y `/aprobar`) maneja el mismo Francisco que el
  teléfono. `?modo=propia` lo devuelve a un Francisco propio.
- **Lo que el guion prometía de más (revisión de Mateo, 5:40 p.m.), al día a las 7:50 p.m.:**
  `BeloMcp` ya existe (D14). El guion ya no dice que la IA redacta: dice que solo entiende y que las
  respuestas salen de plantillas, y el bloque de Mateo habla de MCP. "Deja siempre 300 mil" ya
  cambia el colchón (H-71, P2). Groq no está hecho (no se menciona en el guion).
- **`/api/belo-mcp` está abierta en Vercel** (probado 7:37 p.m.: responde sin token). Cualquiera puede
  crear y confirmar cotizaciones sobre el Francisco compartida, y `/aprobar` muestra el código simulado.
  Antes de grabar, poner `BELO_MCP_TOKEN` en Vercel (P1). Sigue abierta el dom 29 a las 2:15 a.m.
  (revisión de seguridad de P2). La app no usa esa ruta, así que el token no cambia nada de la demo;
  si los organizadores se conectan por MCP, se les pasa el token por el canal privado de la entrega.
- **Webhook de WhatsApp sin `after()`**: carga el estado, corre vigía y pipeline, envía por Twilio y
  llama a la IA antes de responder. Cronometrarlo en la prueba con el teléfono.
- **Twilio y Gemini no están en Vercel** (P3): faltan `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`,
  `TWILIO_WHATSAPP_FROM`, `FRANCISCO_PHONE`, `LLM_PROVIDER` y `GEMINI_API_KEY`, y luego Redeploy. Hasta
  entonces WhatsApp y la IA no corren en producción; el chat web sí (con plantillas).
- Issues abiertos: #20 facturas en el chat (P3) y #5 tipos desde `src/contratos` (P3).

## Decidido
- ~~"Apartar" = convertir a USDT como ahorro en dólares (D12)~~ **reemplazada por D15** (8:10 p.m.):
  Francisco trabaja remoto y le pagan en dólares; el agente actúa en momentos que importan (reparte el
  pago en sobres, avisa cuando el dólar está alto, recuerda pagos que vencen, resumen quincenal) sin
  tocar el núcleo de la plata. Va por fases; hoy solo está la fase 1.
- **El guion v1 cuenta la historia de D12** (saldo ocioso cada 4 h pasado a dólares). Cuando se
  defina qué fases de D15 alcanzan a estar, P4 reescribe el bloque 0:15-1:35 y las cifras de pantalla.
- El Belo simulado se usa por MCP con las herramientas de Belo; pasar a Belo real es cambiar el
  transporte y el token (D14, Mateo).

## Próximos hitos
| Hora | Hito |
|---|---|
| Sáb 3:00 p.m. | Cierre de S0: "saldo" responde en Vercel |
| Sáb 7:00 p.m. | Cierre de S1: saldo ocioso de punta a punta en la web; WhatsApp responde "saldo" |
| Sáb 9:00 p.m. | Línea de corte de WhatsApp y guion del video cerrado |
| Sáb 11:30 p.m. | Clip real de Belo grabado; flujo central por WhatsApp o se suspenden los Should |
| Dom 1:00 a.m. | Facturas extraen bien o se cortan |
| Dom 2:00 a.m. | Congelamiento de funciones (levantado: los organizadores movieron la entrega a las 5:00 p.m. por la demora del MCP; se siguió desarrollando) |
| Dom 10:00 a.m. | Clip real de Belo y WhatsApp probado en el teléfono |
| Dom 11:00 a.m. | Congelamiento de funciones: después solo arreglos pequeños y probados |
| Dom 12:30 p.m. | Clips de la demo grabados (dos tomas de cada uno) |
| Dom 2:30 p.m. | Video editado (3:00 o menos) y dos ensayos cronometrados |
| Dom 4:00 p.m. | Envío en HackRadar (límite real 5:00 p.m.; la hora de margen es para imprevistos) |

## Acciones de las mini-retros
- (Se anotan una o dos al cerrar cada sprint.)

## Un solo Francisco para todos (D29, dom 29, 1:00 p.m.)

Producción ya no separa por navegador: todos ven y cambian el mismo Francisco (metas, resumen, historial, chat y propuestas), guardado en Supabase. Si dos personas usan el chat al mismo tiempo se cruzan, y "Reiniciar todo" le reinicia la demo a todos. Antes de grabar, quien graba reinicia y avisa al grupo que nadie más use la demo.
