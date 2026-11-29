# Plan de diseño: más humano y llamativo, sin dejar de parecer belo.app (D25)

Lo mantiene P3. Se basa en cinco guías de diseño descargadas como texto en `skills-diseno/` (fuera del
repo): Anti UI Slop (Uizze), ThinkUI (la "puerta" de seis preguntas), Taste Skill, Emil Kowalski (Design
Engineering) y las Web Interface Guidelines de Vercel. La referencia sigue siendo belo.app/co (D21):
fondo #0F0F0F, tarjetas #1A1A1A, morado #5818D7 (texto #A98BFF sobre negro), menta, Inter, Sofia Sans
Extra Condensed y Fragment Mono.

## Lo que encontró la revisión (29 nov)

| Señal | Dónde | Guía |
|---|---|---|
| Un destello (✦) como logo, en el botón del chat y en el botón flotante | `Shell`, `ChatFab`, chat | Anti UI Slop: "sparkles" y emoji como íconos son la marca de la UI genérica |
| La insignia del inicio habla del equipo, no de la persona | inicio | ThinkUI: "¿tendría sentido para un competidor sin cambios?" |
| Párrafo del hero de 70 palabras: nada gana | inicio | ThinkUI: "un elemento gana"; Emil: líneas de unos 65 caracteres |
| Entradas de 0,5 a 1 s con curvas débiles y "hover" que también salta en el celular | `globals.css` | Emil: interfaz bajo 300 ms, `ease-out` fuerte, hover solo con puntero fino |
| Botón presionado a 0,98 | `globals.css` | Emil: 0,97 con 160 ms |
| Sin estados de carga ni de error en `/resumen` | `/resumen` | ThinkUI: vacío, cargando, error y desborde |
| Borrar una categoría sin confirmar | `/resumen` | Vercel: acciones destructivas con confirmación |
| Placeholders sin "…" y sin ejemplo | formularios nuevos | Vercel |
| Un `outline-none` | chat | Vercel: nunca sin reemplazo de foco |

## Qué se cambia

1. **Un ícono propio en vez del destello.** Una burbuja de chat (el producto es un agente que habla) en el
   logo, el botón Chat y el botón flotante. Un solo set de íconos, de trazo.
2. **Voz humana.** Saludo según la hora de Bogotá del reloj de la demo ("Buenas noches, Francisco") en el
   resumen; el inicio le habla a quien cobra en dólares, no al jurado; el crédito del equipo queda en el pie.
3. **Un momento llamativo, al estilo de las campañas de belo.app** ("GIRA SIN ROLLOS"): una franja en Sofia
   Sans Extra Condensed en mayúsculas, "COBRA EN DÓLARES. VIVE EN PESOS.", con la menta como acento. Una sola
   por página, sin degradados nuevos ni vidrio.
4. **Movimiento con intención (Emil).** Tokens `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` y
   `--ease-in-out`; entradas de 300 a 450 ms con escalonado corto y no uniforme; botones a `scale(0.97)` en
   160 ms; tarjetas que se levantan solo con mouse (`@media (hover: hover) and (pointer: fine)`); todo se
   apaga con "menos movimiento".
5. **Tipografía (Vercel y Emil).** Títulos con `text-wrap: balance`, párrafos con `pretty`, cifras con
   `tabular-nums`, "…" en estados de carga, `touch-action: manipulation`.
6. **Estados (ThinkUI).** `/resumen` con pantalla de carga que guarda el lugar de cada bloque y pantalla de
   error con "Intentar de nuevo".
7. **Confirmación antes de borrar** una categoría, y placeholders con ejemplo y "…".

## Lo que no se hace (y por qué)

- **Fotos o ilustraciones nuevas:** belo.app usa fotos de personas, pero no hay fotos con derechos para usar
  y Taste pide fotos reales, no inventadas. Se queda con tipografía, color y movimiento.
- **Referencias de pantallas reales (Uizze y ThinkUI MCP):** son servicios pagos; el paso de evidencia se
  hizo con belo.app/co (D21) y los mockups del equipo, y se dice aquí.
- **Cambiar la paleta o las fuentes:** D21 sigue mandando.

## La puerta de ThinkUI, al cerrar

1. **Específico:** la franja, el saldo y el saludo solo tienen sentido para alguien que cobra en dólares en Colombia.
2. **Evidencia:** belo.app/co (campañas en condensada, píldoras, fondo negro) decidió la franja y los botones.
3. **Estados:** `/resumen` con carga, error, historial vacío y nombres largos (truncados); revisado a 375 px.
4. **Contenido:** cifras reales de la demo, sin "John Doe" ni números redondos inventados.
5. **Jerarquía:** en el inicio gana el titular; en el resumen, el balance del año.
6. **Límites:** no se probó en un teléfono físico ni con lector de pantalla real.
