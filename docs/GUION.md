# Guion del video (pitch + demo) · máximo 3:00

Formato pedido: video de 3 minutos o menos, con el problema, la solución, a quién sirve, speech de
los integrantes y demostraciones cortas. Dirige P4. La entrega se aplazó a las 5:00 p.m. del domingo:
clips de la demo hasta las 12:30 p.m., edición y dos ensayos hasta las 2:30 p.m., envío a las 4:00 p.m.

Reglas del texto (de `docs/GUIA-CLAUDE.md`): frases llanas, sin listas en el discurso, sin
"no es X sino Y" y sin frases-eslogan de remate. Pasarlo por `humanizer` antes de grabar.

**Versión 4.1 (dom 29 nov, 12:15 p.m., revisión de producción).** Belita se nombra en lo que se dice (0:15, 0:35, 1:05 y cierre), "más de 1.200 pruebas" (eran 910) y el contacto del teléfono es "Belita". En la web el chat ya se llama "Belita · tu agente de ahorro" y las propuestas dicen que vencen en "hora de la demo". Grabar el reparto aprobándolo antes de subir el dólar (es el orden del guion).

**Versión 4 (dom 29 nov, 11:30 a.m., D27).** El personaje es Francisco (antes Laura) y el agente se presenta como Belita. Los textos de esta página ya están en masculino. Si algún clip grabado antes muestra o dice "Laura", se vuelve a grabar; el número de prueba de Meta no deja poner foto ni nombre, así que en el teléfono el contacto se guarda como "Belita".

**Versión 3 (dom 29 nov, mañana).** Aplica los consejos de `docs/PLAN-DOMINGO.md`: el agente escribe cuando pasa algo, se dicen las 910 pruebas y el bloque de Belo cuenta con honestidad que la demo usa un Belo simulado. Texto revisado con `humanizer`. El chat se graba en WhatsApp (número de prueba de Meta, guardado en el teléfono como "Belita"); el chat web queda de respaldo.

**Versión 2 (sáb 28 nov, noche, rediseño D15).** Francisco trabaja remoto y le pagan en dólares. Las
cifras de pantalla son las que comprueba `src/e2e/guion.test.ts` paso a paso; si esa prueba está en
verde, la demo da exactamente estos números. Cada bloque cabe en su tiempo leyendo a ritmo normal
(unas 2,5 palabras por segundo). La versión 1 (saldo ocioso cada 4 h) quedó reemplazada.

## Reparto

| Rol | Quién | Bloques |
|---|---|---|
| P4 Panel y pitch | Juan Felipe | 0:00-0:35 (problema y Francisco) |
| P3 Conversación | Wilson | 0:35-1:05 y 1:55-2:15 (el pago que llega y la conversación) |
| P2 Motor y orquestador | Jose | 1:05-1:55 (aprobación y alerta de tasa) |
| P1 Plataforma y Belo | Mateo | 2:15-2:40 (Belo real y arquitectura) |
| Todos | Equipo | 2:40-3:00 (cierre) |

Daniel: [por confirmar] qué hace en cámara (puede ir en el cierre o grabar la pantalla).

## Guion

| Tiempo | Quién | En pantalla | Lo que se dice | Criterio que suma |
|---|---|---|---|---|
| 0:00-0:15 | P4 | Cara a cámara; luego un teléfono con WhatsApp | "Si te pagan en dólares, cada mes tienes que decidir cuánto cambiar, cuánto guardar para impuestos y qué pagar primero. Casi todos lo resuelven cambiando todo de una vez." | Presentación |
| 0:15-0:35 | P4 | Francisco (ilustración o foto genérica). En "con reglas que él fija", 6 a 8 s de `/reglas` en el teléfono, bajando hasta "Lo que el agente no hace" (toma C0, sin narración nueva) | "Él es Francisco. Trabaja remoto para una empresa de afuera y le pagan en dólares a su Belo. Vive en WhatsApp. Para él hicimos a Belita, una agente que le ayuda con esas decisiones desde WhatsApp, con reglas que él fija." | Impacto |
| 0:35-1:05 | P3 | C1 "saldo" y C2a: en el panel llega el pago de USD 1.800. En el chat, el reparto (ver tabla de abajo) | "Belita le escribe cuando pasa algo que le importa, por ejemplo cuando le llega el pago. Le propone apartar una parte para impuestos y otra para ahorro, que se quedan en dólares, y cambiar a pesos solo lo que necesita para el mes. Lo demás queda libre para cambiarlo cuando convenga." | Impacto, innovación |
| 1:05-1:30 | P2 | C2b: "sí, adelante" → link → pantalla tipo Belo con el código del correo → "Hecho" en el chat → "metas" | "Él le responde «sí, adelante», como le respondería a un amigo. Belita le manda el link de Belo y él aprueba con el código que le llega al correo. El código nunca pasa por el chat y nada se mueve sin su aprobación." | Control humano |
| 1:30-1:55 | P2 | C3: en el panel el dólar sube a $4.200. Llega la alerta. "dale" → aprobación | "Más tarde el dólar sube por encima del promedio del mes. El agente le avisa una sola vez y le muestra cuánto más recibiría si cambia la mitad de lo que tiene libre. También le dice que no sabe si va a seguir subiendo." | Transparencia, innovación |
| 1:55-2:15 | P3 | C4: "¿me alcanza para unos tenis de 280 mil?" (o la frase libre si Gemini está activo) y C5: el recordatorio del internet | "Puede escribirle como quiera. Si le cuenta que anda antojado de unos tenis, el agente le dice cuánto le queda sobre su colchón. Las cifras las pone siempre el motor y la IA solo conversa. Un día antes de que venza el internet, se lo recuerda." | Innovación, reglas claras |
| 2:15-2:40 | P1 | C6: el diagrama del README; luego el clip de Belo real (`video/clip-belo-10s.mp4`, 10 s) al lado de nuestro `/aprobar`, para que se vea que la aprobación con código es la misma. Termina en "más de 1.200 pruebas" sobre el repo | "La demo corre sobre un Belo simulado que habla el MCP de Belo, con las mismas herramientas para consultar, cotizar y confirmar. Para comprobarlo, hicimos una transferencia con una cuenta real: se aprueba con un código del correo, igual que en la demo, y la plata llegó. Por dentro hay más de 1.200 pruebas automáticas, montos con decimales exactos y topes diarios y mensuales." Si se quita el clip, se quita la segunda frase. | Viabilidad de implementación y técnica |
| 2:40-3:00 | Todos | Equipo en cuadro; logo, URL de la demo y del repo | "Somos Piedra-hito. Belita le propone y Francisco decide qué hacer con cada dólar: aprueba cada movimiento en Belo. El código y la demo están en los links. Gracias." | Presentación |

Si sobra tiempo, en 1:55-2:15 se puede mostrar el **resumen** de la quincena (C7). Si falta, se corta
primero el recordatorio del internet y después la frase de "metas" en 1:05-1:30.

## Lo que sale en pantalla (para quien graba y edita)

Con los datos de Francisco y después de Reiniciar. Francisco arranca con $1.450.000 y 120,50 USDT; el dólar
está en $4.000 y el promedio del mes en $3.950.

| Paso | Lo que se hace | Lo que debe verse |
|---|---|---|
| C1 | "saldo" | Pesos $1.450.000 ($930.000 en tus sobres · $520.000 libres) · Dólares digitales 120,50 USDT (100,00 USDT en tus sobres · 20,50 USDT libres). Lo apartado en sobres sigue en Belo, pero no está libre (#22) |
| C2a | Panel → Simular movimiento: **Ingreso**, **Dólares (USDT)**, 1800, "Pago Northwind" | "¡Te llegó tu pago de USD 1.800! Te propongo repartirlo así: • Impuestos: USD 270 (15%), se quedan en dólares • Ahorro: USD 360 (20%), también en dólares • Para el mes: USD 750 a pesos, son $3.000.000 con el dólar a $4.000 • Libres: USD 420 en dólares, te aviso cuando el dólar esté bueno para cambiarlos" |
| C2b | "sí, adelante" | Link `/aprobar/op-…`, vence en 15 minutos |
| C2b | Pantalla de aprobación: código del correo simulado → Aprobar | "Hecho: cambié USD 750 y te llegaron $3.000.000 en pesos. Aparté USD 270 para impuestos y USD 360 para tu ahorro, en dólares." Saldo: $4.450.000 y 1.170,50 USDT |
| C2b | "metas" | Ahorro: 460,00 USDT de 5.000,00 USDT (9%) |
| C3 | Panel → Dólar → **$4.200** | "Ojo: el dólar está a $4.200, 6,3% por encima del promedio del mes ($3.950). Tienes USD 440,50 libres, sin contar impuestos ni ahorro. Te propongo cambiar USD 220,25 hoy: recibes $925.050, unos $55.062 más que al promedio. No sé si va a seguir subiendo, por eso solo una parte." |
| C3 | "dale" → aprobar | Saldo: $5.375.050 y 950,25 USDT. **No mover el dólar entre la alerta y el "dale"**: Belo cotiza con la tasa del momento y la cifra cambiaría |
| C4 | "¿me alcanza para unos tenis de 280 mil?" | "Sí. Después de gastar $280.000 te quedan $4.795.050 por encima de tu colchón de $300.000." Con Gemini activo, "ando antojado de unos tenis de 280 lucas" da una frase del agente y debajo esta misma línea |
| C4 (opcional) | "quiero ahorrar para un viaje a Cartagena de 2 millones" | "Listo, creé tu meta *Viaje a Cartagena*: $2.000.000." y en cuántos meses la logra con el 10% de su pago. Otras que lucen en cámara: "¿cómo está el dólar?", "cambia 100 dólares a pesos", "¿qué me recomiendas para ahorrar más?" |
| C4 | "por qué" | "Regla: alerta de tasa" y la cuenta "USD 220,25 × $4.200 = $925.050", con "Es una comparación con el promedio, no una predicción." |
| C5 | Panel → **Adelantar 24 h** | "Te recuerdo: Internet vence mañana (30 nov). Son $89.900 a @conexion-hogar. Te quedarían $5.285.150 en pesos." → "sí, adelante" → aprobar |
| C7 | "resumen" | "Tu resumen de la quincena (16 al 30 nov): te entraron USD 1.800 y cambiaste USD 970,25 a pesos ($3.925.050), apartaste USD 270 para impuestos y USD 360 para ahorro, pagaste Internet ($89.900)…" |

Si alguien dice una cifra en voz, que sea una de esta tabla.

## Lista de clips a grabar (dom, hasta las 12:30 p.m.)
- [ ] Antes de grabar: volver a unir el teléfono al sandbox, abrir `/panel?modo=grabacion` (así el panel maneja el Francisco del teléfono), pulsar Reiniciar y comprobar que abre. Reiniciar también deja `/reglas` como al inicio: si alguien cambió el colchón, el reparto o los topes, las cifras del guion no cuadran hasta reiniciar. En producción solo maneja la demo quien graba; el resto no la toca mientras se graba.
- [x] WhatsApp (Meta) y Gemini activos en producción (dom 29, 10:30 a.m.). Si WhatsApp falla al grabar, C1 a C5 se graban en el chat web `/chat`, que tiene la misma conversación.
- [ ] Correr antes `npm test -- src/e2e/guion.test.ts`: si está en verde, las cifras de la tabla salen iguales.
- [ ] Atajo para grabar el chat web: en `/chat` está "Prueba la demo en 4 pasos" (llega el pago, el dólar sube a $4.200, pasa un día, reiniciar). Con `/panel?modo=grabacion` abierto antes en ese navegador, mueve el mismo Francisco del teléfono. Da las mismas cifras de la tabla.
- [ ] C0 `/reglas` en el teléfono (375 px), de arriba hasta "Lo que el agente no hace" (8 s). Se graba después de Reiniciar para que salgan los números del guion.
- [ ] C1 y C2 (pantalla dividida: panel a la izquierda, teléfono o `/chat` a la derecha; luego la pantalla de aprobación; 40 s en total).
- [ ] C3 alerta de tasa con su aprobación (20 s).
- [ ] C4 "¿me alcanza…?" o la frase libre, y "por qué" (teléfono, 15 s).
- [ ] C5 recordatorio del internet (10 s).
- [x] C6 belotag real aprobado (Mateo, dom 29 10:09 a.m.). Editado en `video/clip-belo-10s.mp4` (fuera del repo), sin nombre, belotag, referencia ni código.
- [ ] Diagrama de arquitectura (README) y URL https://banca-agentica-sandy.vercel.app.
- [ ] Respaldo: los mismos clips grabados en el chat web.
- [ ] Extra si hubo tiempo: C7 "resumen", "mándale 50 mil a mamá" o la factura con alerta (`/panel` → "Probar una factura" → "Sube 35%").

## Ensayo
Dos pasadas cronometradas antes de editar. Si el corte pasa de 3:00, se recorta primero el
recordatorio del internet (C5) y después la frase de "metas".
