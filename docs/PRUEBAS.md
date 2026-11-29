# Pruebas unitarias: análisis y resultados

Lo mantiene P3. Se actualiza cada vez que se agregan pruebas o cambia algo que ellas cuidan.

**Última corrida:** dom 29 nov 2026, al unir en `main` `Alpha1.0` (historial de pagos en Supabase) y `feat/resumen-plantilla` (plantilla, categorías y diseño) con lo último del equipo: 1.189 pruebas en 110 archivos, todas en verde.

| Resultado | Valor |
|---|---|
| Pruebas | **1.189 pasan, 0 fallan** (`main` del equipo, resumen del año con la plantilla y categorías, facturas por foto e historial de pagos en Supabase) |
| Archivos de prueba | 110 |
| Tiempo | unos 2 s en total (fuera de iCloud) |
| Lint (`npm run lint`) | sin errores ni avisos |
| Tipos (`tsc --noEmit`) | sin errores |
| Compilación (`next build`) | correcta, 21 rutas |
| Antes de este trabajo | 590 pruebas en 52 archivos |

## Cómo correrlas

```bash
npm test
```

Lo mismo que corre el CI en cada push a `main` (lint, tipos y pruebas):

```bash
npm run check
```

Si el proyecto está en una carpeta sincronizada con iCloud (por ejemplo, el Escritorio), las pruebas se pueden
quedar colgadas leyendo `node_modules`. Fuera de iCloud corren en unos 2 segundos.

## Qué cubren, por área

| Área | Archivos | Pruebas | Qué cuidan |
|---|---|---|---|
| `lib/agent` | 9 | 199 | Comandos del chat, explicaciones, intérprete y conversación con IA (simulada), facturas en el chat, tarjetas |
| `lib/engine` | 15 | 105 | La plata: topes, reparto del pago, alerta del dólar, colchón, metas, redondeo, dividir la cuenta, formato y fechas de Bogotá. Incluye pruebas de propiedades con `fast-check` (1.500 casos al azar por regla) |
| `lib/orchestrator` | 5 | 66 | Propuesta → aprobación con código → resultado, vencimientos, metas, cancelar y reenviar código |
| `lib/rules` | 5 | 46 | Reglas editables, validación de cada campo y choques entre campos |
| `lib/channels` | 6 | 44 | Entrada de mensajes, WhatsApp por Twilio y por Meta, firmas |
| `app/chat` | 3 | 38 | Negritas y links del chat, botones de las tarjetas, textos de las tarjetas, voz |
| `app/panel` | 4 | 32 | Acciones del panel, bitácora, CSV, topes y eventos del vigía |
| `e2e` | 1 | 30 | El guion del video de punta a punta, con las cifras de pantalla |
| `app/api` | 4 | 28 | Webhooks de WhatsApp, `/api/chat` y `/api/historial` |
| `lib/belo` | 4 | 26 | El Belo simulado y su servidor MCP |
| `lib/db` | 4 | 20 | Estado compartido, un Francisco por sesión y el cliente de Supabase |
| `lib/invoices` | 2 | 20 | Lectura de facturas y sus alertas |
| `app/aprobar` | 3 | 19 | Código de 6 dígitos, reenviar, cancelar, cuenta regresiva y textos de la pantalla |
| `lib/watcher` | 2 | 13 | Vigía y reloj simulado |
| `lib/profiles` | 1 | 10 | Comparador de perfiles |
| `lib/format`, `app/reglas`, `components` | 3 | 10 | Formato de dinero, guardar reglas y botón flotante del chat |
| `lib/dashboard`, `app/resumen`, `api/resumen`, `agent/category-chat` | 9 | 113 | Resumen del año, la plantilla Resumen.xlsx llena (cada fórmula da las mismas cifras que el resumen, nada más de la plantilla cambia), el evaluador de fórmulas, ZIP, el PDF con las 7 hojas, categorías editables (validación, estado de la demo, Reiniciar), el chat de categorías (lo que entiende y lo que deja pasar), acciones de `/resumen` y el saludo |
| `lib/dashboard/sync`, `lib/db/history-store` | 1 | 9 | Historial de pagos en sus tablas (D26): ejemplo sembrado una sola vez, Belo y agente al día, borrar lo que ya no existe, una demo por fila, bitácora y metas, CSV de pagos |

## Lo que se agregó en esta ronda (116 pruebas en 19 archivos de prueba nuevos)

**Fase 1. Entradas al sistema (seguridad y plata):** webhooks de Twilio y Meta (firma inválida → 403 sin ejecutar
nada, número no vinculado, mensajes repetidos de Meta, errores internos), `/api/chat` (validación del texto y
que un error no muestre detalles internos), `/api/historial` (CSV con BOM) y las acciones del servidor de
`/aprobar`, `/panel` y `/reglas` (código de 6 dígitos, referencia, montos, horas, dólar, lista blanca de
redirecciones, metas, Rechazar y guardar reglas sin dejar nada a medias).

**Fase 2. Utilidades de dinero, tiempo y validación:** `engine/money` (ya no acepta "300.000" como 300 pesos ni más
de 2 decimales), `engine/bogota` (medianoche y fin de mes en hora de Colombia), `lib/format`, reloj simulado,
validación de `/reglas`, textos de las alertas de factura y cliente de Supabase.

**Fase 3. Lógica de las pantallas:** se sacó a funciones puras, sin cambiar lo que se ve, y se probó:
`app/chat/chat-logic.ts`, `app/chat/cards-view.ts`, `app/aprobar/[ref]/code-input.ts`, `app/aprobar/[ref]/view.ts`,
`describeEvent` en `app/panel/overview.ts` y `components/chat-fab.ts`. Ayudas compartidas en `src/test/next-mocks.ts`.

## Resumen del año (`/resumen`, D23)

49 pruebas en 4 archivos: `lib/dashboard/dashboard.test.ts`, `lib/dashboard/data.test.ts`,
`app/resumen/view.test.ts` y `app/api/resumen/route.test.ts`. Además del navegador (escritorio y 375 px, las
cuatro pestañas, descargas con 200 y el tipo de archivo correcto, sin avisos de hidratación), el PDF se pasó a
imagen página por página y el Excel se abrió con Quick Look de macOS. Eso encontró cuatro errores, ya corregidos:

1. "Mercado Libre" caía en Comida por la palabra "mercado". Ahora es Compras.
2. "Reparación del celular" caía en Servicios por "celular"; el ejemplo se cambió a una reparación de la casa.
3. En el PDF, los títulos largos de las tablas ("Entretenimiento") se montaban sobre la columna de al lado:
   se medían con un ancho de letra aproximado. Ahora se usan los anchos reales de Helvetica y el título que no
   cabe se achica.
4. En el Excel la tasa de ahorro salía como "6080,0%" en algunos visores. Ahora va como fracción con formato
   de porcentaje, y cada fórmula guarda su valor ya calculado para los visores que no calculan.

## Facturas por foto (rama `feat/facturas-por-foto`, 40 pruebas)

| Archivo | Qué cuida |
|---|---|
| `lib/invoices/photo.test.ts` | Tipo real por los bytes (un PDF renombrado no pasa), tamaño, que la foto vaya a la IA en base64 con más tiempo, `NO_ES_FACTURA` e `ILEGIBLE`, fallas de la IA, y que la transcripción pase por los mismos guardianes que el texto (subida, otro belotag, instrucción escondida en la foto) |
| `lib/agent/gemini-image.test.ts` | La imagen viaja como `inlineData` en el mismo mensaje y la llave nunca va en la URL |
| `lib/agent/invoice-photo.test.ts` | Propone el pago solo si todo coincide y pide comparar con la foto; con alertas solo avisa; un mensaje claro por cada problema |
| `lib/channels/photo-inbound.test.ts` | En la conversación queda el aviso, no la foto |
| `app/api/chat/foto/route.test.ts` | 400 sin foto, 415 si no es imagen, 413 si pesa de más (aunque el encabezado mienta), 500 sin detalles internos |
| `app/chat/photo-resize.test.ts` y `chat-logic.test.ts` | Achicar sin deformar ni agrandar, mismo límite en chat y servidor, y botones en la tarjeta de factura solo si hay propuesta |

Rompiendo a propósito: aceptar cualquier archivo (2 pruebas en rojo), proponer pago con alertas (2) y analizar una
foto que no es factura (3). **No probado aquí:** la lectura real con Gemini (no hay llave en local).

## Fotos reales de facturas (carpeta Sample_facturas, 20 imágenes)

Las imágenes no se suben al repo (traen datos personales). Sus transcripciones, con nombres, documentos y correos
cambiados por datos ficticios, están en `src/lib/invoices/fixtures/fotos-reales.ts` y las prueba
`fotos-reales.test.ts`: cada una con el encabezado de la IA (foto) y sin él (pegada como texto).

| Fotos | Qué son | Resultado |
|---|---|---|
| 01, 02, 04, 05, 06, 10, 12, 13, 14 | Comprobantes de pagos ya hechos: Bancolombia, PlacetoPay, consignación Davivienda, vouchers Redeban | Se reconocen como **pagados**: "Es un comprobante de un pago que ya se hizo… No hay nada que pagar". Montos de $25.200 a $2.560.000 bien leídos |
| 07, 08, 09 | Tiquetes de caja con coma de miles ("TOTAL 14,500", "$19,000", "T O T A L") | Pagados, $14.500, $19.000 y $44.100; no confunde "Total Registros 0004" ni "12,184.87" |
| 11 | Factura electrónica de Avianca con los valores borrados | $599.870 desde el "valor en letras" |
| 15, 16 | Factura del acueducto y pantalla de pago de servicios | **Por pagar**, $81.900. Sin belotag: avisa y no propone pagar |
| 17 | Compra por confirmar en Mercado Libre | Por pagar, $2.179.900 (no confunde la cuota de $242.211) |
| 03, 18, 19, 20 | Orden médica, exámenes y hoja de fórmulas | No son documentos de pago. Si la IA los transcribe igual, un examen con "P=$20" no se vuelve una factura |

En el navegador, las 20 fotos se subieron por el botón del chat: todas pasaron (HTTP 200). Las de 5 MB y 5712×4284 se
achicaron a ~1,2 MB (lado mayor 3.072 px, para que el tiquete largo siga legible).

**Lo que se corrigió con estas fotos:** montos con coma de miles y "T O T A L" espaciado, etiqueta y valor en líneas
separadas, "valor en letras", comprobantes de algo ya pagado (antes se trataban como cuentas por cobrar), quién cobra
(por etiqueta Comercio/Emisor, junto al NIT o en las primeras líneas, y "Sin nombre visible" en vez de inventarlo),
montos menores a $100 que no son totales, y fotos subidas a 3.072 px en vez de 2.000.

**Límite de esta prueba:** la lectura de la imagen la hizo una persona en lugar de Gemini (no hay llave en local). Lo
que se probó es todo lo que pasa después de la lectura, con los textos que verían Gemini y el chat.

## Plantilla del usuario y categorías editables (D24, D25)

60 pruebas nuevas en 6 archivos (`template.test.ts`, `category-store.test.ts`, `agent/category-chat.test.ts`,
`resumen/actions.test.ts`, `resumen/greeting.test.ts` y la ruta de descarga). Lo que cuidan:

- **Las fórmulas de la plantilla dan exactamente las cifras del resumen**: cada categoría de cada mes, cada
  semana, ingresos, balance y totales, sin ningún error en las 1.267 fórmulas.
- **Nada más de la plantilla cambia**: mismos archivos, mismos estilos, dibujos y textos compartidos byte a
  byte, mismas fórmulas; solo cambian los datos. El `.xlsx` se vuelve a leer sin problemas.
- **El PDF trae las 7 hojas** con sus cifras como se ven en Excel, y su tabla de referencias es válida.
- **El chat no le roba frases a otros comandos**: "pon 50 mil en viaje" sigue siendo una meta, "manda 20 mil
  a @sofi" un envío y "¿cuánto gasté?" el resumen de gastos.

Además se revisó a mano: el Excel con Quick Look de macOS, el PDF pasado a imágenes página por página y
`/resumen` en el navegador a 375 px (siete pantallas sin desbordarse a lo ancho). Eso encontró y se corrigió:
la lista de categorías se salía a 449 px en el celular, y después de guardar la página volvía arriba.

## Errores que encontraron las pruebas (y se corrigieron)

1. **Firma de Twilio detrás de un túnel.** `/api/whatsapp` arma la URL pública con `x-forwarded-host`; si ese host no
   trae puerto, se quedaba con el interno (`https://demo.example:3000/...`) y la firma nunca coincidía. Afectaba
   pruebas con túnel (por ejemplo ngrok contra `localhost:3000`). En Vercel no se notaba. Corregido en
   `src/app/api/whatsapp/route.ts`.
2. **Negritas del chat.** Un texto como `*a\nb*` (asteriscos con un salto de línea en medio) se marcaba como negrita.
   En el chat no pasaba porque se aplica línea por línea, pero ahora la función solo marca `*texto*` en una línea.

## ¿Las pruebas de verdad atrapan errores?

Se rompió a propósito cada protección importante, en una copia, y se comprobó que las pruebas se ponen en rojo:

| Protección rota a propósito | Pruebas que fallaron |
|---|---|
| El webhook de Twilio deja de validar la firma | 3 |
| Las acciones del panel redirigen a cualquier `returnTo` | 1 |
| `/aprobar` acepta un código de 5 dígitos | 1 |
| La plata acepta 3 decimales | 2 |
| El reloj se puede adelantar más de 48 h | 1 |

Al restaurar la copia, volvieron a pasar las 706.

## Verificación en el navegador (localhost)

Recorrido completo con la historia de D15: Reiniciar → ingreso de USD 1.800 → el vigía muestra el ingreso y el
dólar a $4.200 → en el chat llega la tarjeta "Propuesta · Reparto de tu pago en dólares" con sus botones →
"Sí, adelante" oculta los botones y muestra la tarjeta de aprobación → en `/aprobar` el código pegado con
espacio ("493 615") llena las 6 casillas, la cuenta regresiva corre (14:59) y el botón flotante no aparece →
"Aprobada y completada".

## Lo que no tiene pruebas automáticas (y por qué)

- **Pantallas dibujadas** (clics, foco de las casillas, animaciones, voz real del navegador). Necesitan
  `@testing-library/react` y `jsdom`, que son dependencias nuevas y las aprueba Mateo (D17). Se revisan a mano.
- **Cobertura en porcentaje.** Necesita `@vitest/coverage-v8` (otra dependencia). Hoy se mide por archivos: de 34
  archivos sin prueba directa quedan 19, y todos son componentes de React (las pantallas, cuya lógica ya se probó
  aparte en la fase 3), los íconos, el layout o el script de una sola vez `db/seed.ts`.
- **Servicios reales** (Supabase, Twilio, Meta, Gemini). Las pruebas usan versiones simuladas y nunca tocan
  producción: `vitest.config.mts` vacía las llaves de Supabase.

## Riesgo conocido del build

`next build` descarga las fuentes de Google (Inter, Sofia Sans Extra Condensed, Fragment Mono) al compilar. El 29 nov
una compilación falló una vez en `next/font` por una descarga fallida y pasó al repetirla sin cambios. Si el CI
falla en ese paso, basta con volver a correrlo.

## Siguientes pasos sugeridos

1. Si Mateo aprueba las tres dependencias: pruebas de componentes para el chat y `/aprobar`, y reporte de cobertura.
2. Una prueba con Supabase real en una base de pruebas aparte (nunca la fila de producción) para `withDemoState`
   con `DEMO_PER_SESSION=1`.
