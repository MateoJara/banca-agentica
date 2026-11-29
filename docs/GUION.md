# Guion del video (pitch + demo) · máximo 3:00

Formato pedido: video de 3 minutos o menos, con el problema, la solución, a quién sirve, speech de
los integrantes y demostraciones cortas. Dirige P4. Guion cerrado el sábado a las 9:00 p.m.; clips
de la demo el domingo a las 8:00 a.m.; edición a las 9:00 a.m.; envío a las 10:30 a.m.

Reglas del texto (de `docs/GUIA-CLAUDE.md`): frases llanas, sin listas en el discurso, sin
"no es X sino Y" y sin frases-eslogan de remate. Pasarlo por `humanizer` antes de grabar.

**Versión 1 (sáb 28 nov, tarde).** Los textos de pantalla salen de correr el flujo completo en local
con los datos de Laura. Cada bloque cabe en su tiempo leyendo a ritmo normal (unas 2,5 palabras
por segundo).

## Reparto

| Rol | Quién | Bloques |
|---|---|---|
| P4 Panel y pitch | Juan Felipe | 0:00-0:40 (problema y Laura) |
| P3 Conversación | Wilson | 0:40-1:10 (WhatsApp y saldo ocioso) |
| P2 Motor y orquestador | Jose | 1:10-1:55 (aprobación, "¿me alcanza?" y "por qué") |
| P1 Plataforma y Belo | Mateo | 1:55-2:40 (Belo real y arquitectura) |
| Todos | Equipo | 2:40-3:00 (cierre) |

Daniel: [por confirmar] qué hace en cámara (puede ir en el cierre o grabar la pantalla).

## Guion

| Tiempo | Quién | En pantalla | Lo que se dice | Criterio que suma |
|---|---|---|---|---|
| 0:00-0:15 | P4 | Cara a cámara; luego un teléfono con WhatsApp | "¿Cuánta plata tienes quieta en tu cuenta en este momento? Casi nadie lo sabe. Y aunque le sobre, casi nadie ahorra lo que quisiera." | Presentación |
| 0:15-0:40 | P4 | Laura (ilustración o foto genérica) y su día | "Ella es Laura, diseñadora freelance en Bogotá. Le pagan por belotag, vive en WhatsApp y deja plata quieta porque ahorrar le exige acordarse, decidir y abrir otra app. Para ella hicimos un agente que hace esas tareas pequeñas por ella, con reglas que ella fija." | Impacto |
| 0:40-0:50 | P3 | C1: Laura escribe "saldo" y recibe pesos $1.450.000 y 120,50 USDT | "Laura le escribe por WhatsApp, en el chat que ya usa, y el agente le responde con su saldo en un mensaje." | Innovación |
| 0:50-1:10 | P3 | C2a: en el panel, tres gastos y adelantar 4 h. Llega el aviso: $1.071.400 sobre el colchón, propuesta de pasar $535.700 a USDT y te quedarían $835.700 en pesos | "Pasaron cuatro horas sin movimiento y le sobra más de un millón sobre su colchón. El agente le propone pasar la mitad a dólares digitales para ahorrar. Le dice qué regla lo activó, la cuenta y cuánto le queda en pesos." | Impacto, transparencia |
| 1:10-1:35 | P2 | C2b: "sí, adelante" → link → pantalla de aprobación tipo Belo con el código del correo → "Hecho" en el chat → "metas": Viaje pasa de 31% a 48% | "Ella le dice "sí, adelante" y el agente le manda el link de Belo. Aprueba con el código que le llega al correo, nunca en el chat. Le confirman el resultado y su meta del viaje avanza. Nada se movió sin su permiso." | Control humano |
| 1:35-1:55 | P2 | C3: "¿me alcanza para unos tenis de 280 mil?" → "Sí… te quedan $255.700 por encima de tu colchón"; luego "por qué" con la regla y la cuenta | "También puede preguntar si le alcanza para algo, o pedir el porqué de cualquier propuesta. La IA solo entiende lo que escribe. Los montos los calcula un motor con las reglas y los topes que ella fijó, y cada respuesta sale de plantillas fijas." | Innovación, transparencia |
| 1:55-2:20 | P1 | C4: belotag real aprobado en Belo con el correo. **Plan B** si no hay clip: la pantalla de aprobación simulada | "Esto corre sobre lo que Belo ofrece hoy. Usamos su MCP para leer saldos y movimientos y para crear la operación, y la aprobación es la misma de Belo, con link y código. Esta transferencia es real." **Plan B:** "El MCP de Belo ya ofrece la cotización y la aprobación por link. En la demo la imitamos con los mismos pasos." | Viabilidad de implementación |
| 2:20-2:40 | P1 | C5: diagrama de arquitectura y la URL | "La app está desplegada y habla con Belo por MCP, con sus mismas herramientas. Hoy del otro lado hay un simulador; pasar a Belo real es cambiar la conexión y el token. Los montos usan decimales exactos y cada operación tiene estados y no se puede duplicar." | Viabilidad técnica |
| 2:40-3:00 | Todos | Equipo en cuadro; logo, URL de la demo y del repo | "Somos Piedra-hito. Laura ahorra sin abrir otra app y aprueba cada peso en Belo. El código y la demo están en los links. Gracias." | Presentación |

Si sobra tiempo en el ensayo, en 1:35-1:55 se puede sumar C6 ("mándale 50 mil a mamá" →
propuesta de enviar $50.000 a @mama-laura con la misma aprobación). Si falta, se corta primero.

## Lo que sale en pantalla (para quien graba y edita)

Con los datos de Laura y después de Reiniciar:

| Paso | Lo que se hace | Lo que debe verse |
|---|---|---|
| C1 | "saldo" | Pesos $1.450.000 · Dólares digitales 120,50 USDT |
| C2a | Panel: gastos de 23.400, 8.200 y 47.000; Adelantar 4 h | Panel: saldo $1.371.400 y "Saldo quieto". Chat: "Tu saldo lleva 4 h quieto y tienes $1.071.400 sobre tu colchón de $300.000. Te propongo pasar $535.700 a dólares digitales (USDT)… Te quedarían $835.700 en pesos." |
| C2b | "sí, adelante" | Link `/aprobar/op-…`, vence en 15 minutos |
| C2b | Pantalla de aprobación: código del correo simulado → Aprobar | "Aprobada y completada". Chat: "Hecho: se completó pasar $535.700…" |
| C2b | "metas" | Viaje: $1.465.700 de $3.000.000 (48%). Antes de aprobar estaba en 31% |
| C3 | "¿me alcanza para unos tenis de 280 mil?" | "Sí. Después de gastar $280.000 te quedan $255.700 por encima de tu colchón de $300.000." |
| C3 | "por qué" | Regla, datos, la cuenta 1.371.400 - 300.000 = 1.071.400 × 50% = 535.700 y "Nada se mueve sin tu aprobación en Belo." |

Si alguien dice una cifra en voz, que sea una de esta tabla.

## Lista de clips a grabar (dom 8:00 a.m.)
- [ ] Antes de grabar: volver a unir el teléfono al sandbox, abrir `/panel?modo=grabacion` (así el panel maneja la Laura del teléfono), pulsar Reiniciar y comprobar que abre. En producción solo maneja la demo quien graba; el resto no la toca mientras se graba.
- [ ] Comprobar que Twilio y Gemini estén en Vercel (P3). Si WhatsApp no responde, C1 a C3 se graban en el chat web `/chat`, que tiene la misma conversación.
- [ ] C1 "saldo" (teléfono, 10 s).
- [ ] C2 Saldo ocioso completo con aprobación (pantalla dividida: panel a la izquierda, teléfono o `/chat` a la derecha; luego la pantalla de aprobación; 45 s en total).
- [ ] C3 "¿me alcanza…?" y "por qué" (teléfono, 20 s).
- [ ] C4 Belotag real aprobado (grabado por Mateo el sábado antes de las 11:30 p.m.). Si no sale, plan B del bloque 1:55-2:20.
- [ ] C5 Arquitectura (diagrama del README o del documento maestro) y URL https://banca-agentica-sandy.vercel.app.
- [ ] Respaldo: los mismos clips C1 a C3 grabados en el chat web.
- [ ] Extra si hubo tiempo: C6 "mándale 50 mil a mamá".
- [ ] Extra si hubo tiempo: C7 factura con alerta. En `/panel` → "Probar una factura" → ejemplo "Sube 35%" → Leer factura: sale "Subió 35,03%: la vez pasada pagaste $89.900 y ahora piden $121.400". Puede reemplazar 1:35-1:55 si queda mejor.

## Ensayo
Dos pasadas cronometradas antes de editar. Si el corte pasa de 3:00, se recorta primero 2:20-2:40 y
después la frase de "metas" en 1:10-1:35.
