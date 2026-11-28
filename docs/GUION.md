# Guion del video (pitch + demo) · máximo 3:00

Formato pedido: video de 3 minutos o menos, con el problema, la solución, a quién sirve, speech de
los integrantes y demostraciones cortas. Dirige P4. Guion cerrado el sábado a las 9:00 p.m.; clips
de la demo el domingo a las 8:00 a.m.; edición a las 9:00 a.m.; envío a las 10:30 a.m.

Reglas del texto (de `docs/GUIA-CLAUDE.md`): frases llanas, sin listas en el discurso, sin
"no es X sino Y" y sin frases-eslogan de remate. Pasarlo por `humanizer` antes de grabar.

| Tiempo | Quién | En pantalla | Lo que se dice | Criterio que suma |
|---|---|---|---|---|
| 0:00-0:15 | P4 | Cara a cámara; luego un teléfono con WhatsApp | "¿Cuánta plata tienes quieta en tu cuenta en este momento? La mayoría no sabe, y casi nadie ahorra lo que quisiera, aunque le sobre." | Presentación |
| 0:15-0:40 | P4 | Laura (ilustración o foto genérica) y su día | "Ella es Laura, diseñadora freelance en Bogotá. Le pagan por belotag, vive en WhatsApp y deja plata quieta porque ahorrar le exige acordarse, decidir y abrir otra app. Para ella construimos un agente que hace esas tareas pequeñas por ella." | Impacto |
| 0:40-1:00 | P3 | Clip: "saldo" → respuesta en una línea | "Laura le habla por WhatsApp, en el chat que ya usa. El agente conoce su saldo y sus metas, y responde en una línea." | Innovación |
| 1:00-1:35 | P3 → P2 | Clip: en el panel, tres gastos (23.400, 8.200 y 47.000) y adelantar 4 h → propuesta de saldo ocioso ($1.071.400 sobre el colchón, pasar $535.700 a USDT) → "1" → link → código → resultado y meta avanzando | "Pasaron cuatro horas sin movimiento y le sobra más de un millón sobre su colchón. El agente le propone pasar la mitad a dólares digitales para ahorrar, le dice qué regla lo activó y cuánto le queda en pesos. Ella responde 1, aprueba en Belo con su código y recibe el resultado. Nada se movió sin su permiso." | Impacto, control humano |
| 1:35-1:55 | P2 | Clip: "¿me alcanza para unos tenis de 280 mil?" y luego "por qué" | "Puede preguntar si le alcanza para algo, o pedir el porqué de cualquier propuesta. La IA entiende lo que escribe y redacta; los montos los calcula un motor con reglas y topes que ella fija." | Innovación, transparencia |
| 1:55-2:20 | P1 (Mateo) | Clip real: belotag aprobado en Belo con el correo | "Esto ya corre sobre lo que Belo ofrece hoy. Usamos su MCP para leer saldos y movimientos y para crear la operación, y la aprobación es la misma de Belo, con link y código. Esta transferencia es real." | Viabilidad de implementación |
| 2:20-2:40 | P1 | Diagrama de arquitectura y la URL | "La app está desplegada. Belo vive detrás de una sola interfaz, así que pasar del simulador a producción es cambiar una variable. Los montos usan decimales exactos y cada operación tiene estados e idempotencia." | Viabilidad técnica |
| 2:40-3:00 | Todos | Equipo en cuadro; logo y URL del repo | "Somos Piedra-hito. Queremos que ahorrar le cueste a Laura un toque en WhatsApp. Gracias." | Presentación |

## Lista de clips a grabar (dom 8:00 a.m.)
- [ ] Antes de grabar: volver a unir el teléfono al sandbox, pulsar Reiniciar en el panel y comprobar que abre. En producción solo maneja la demo quien graba.
- [ ] Cifras que salen en pantalla con los datos de Laura: saldo $1.450.000; tras los tres gastos $1.371.400; sobre el colchón $1.071.400; propuesta $535.700 a USDT. Después de aprobar, "¿me alcanza para unos tenis de 280 mil?" responde que quedan $255.700 sobre el colchón. Si alguien dice una cifra en voz, que sea esta.
- [ ] C1 "saldo" (teléfono, 10 s).
- [ ] C2 Saldo ocioso completo con aprobación (teléfono + pantalla tipo Belo, 35 s, en pantalla dividida con el panel).
- [ ] C3 "¿me alcanza…?" y "por qué" (teléfono, 20 s).
- [ ] C4 Belotag real aprobado (grabado por Mateo el sábado antes de las 11:30 p.m.).
- [ ] C5 Arquitectura (diagrama del documento maestro) y URL.
- [ ] Respaldo: los mismos clips C1 a C3 grabados en el chat web.
- [ ] Extra si hubo tiempo: factura con alerta de +35% (reemplaza 1:35-1:55 si queda mejor).

## Ensayo
Dos pasadas cronometradas antes de editar. Si el corte pasa de 3:00, se recorta primero 2:20-2:40.
