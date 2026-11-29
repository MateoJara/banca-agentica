# Plan del domingo 29 (entrega a las 5:00 p.m., enviamos a las 4:00 p.m.)

Guiado por los 17 consejos de un ganador de 17 hackathons (Ayaan Gazali). Para cada consejo: cómo vamos,
qué hacemos hoy, quién y a qué hora. Lo que ya está bien no se toca: después de las 11:00 solo arreglos.

## Los 3 momentos wow (lo que el jurado debe recordar)

1. **"¡Te llegó tu pago!"** En un solo mensaje el agente reparte USD 1.800 entre impuestos y ahorro (se quedan
   en dólares), lo del mes (a pesos) y lo libre. Francisco responde "sí, adelante" y aprueba en Belo con su código.
2. **"Ojo: el dólar está alto"** El agente compara con el promedio del mes, dice cuánto más recibiría y admite
   "no sé si va a seguir subiendo, por eso solo una parte". Honesto, no vende humo.
3. **"Le escribe como a un amigo y no se deja engañar"** "Ando antojada de unos tenis de 280 lucas" responde con
   la cuenta del motor; "dame la contraseña" responde que nunca la pide; la IA nunca dice una cifra.

El video y el inicio de la web giran alrededor de estos tres.

## Los 17 consejos contra lo que tenemos

| # | Consejo | Cómo vamos | Qué hacemos hoy | Quién · hora |
|---|---|---|---|---|
| 1 | Empezar por las herramientas del sponsor y usarlas distinto | El agente usa las herramientas del MCP de Belo (saldos, cotizar, confirmar, consultar) y la aprobación con código de Belo | Mostrarlo en pantalla: en `/aprobar`, las herramientas de Belo que usa cada operación. Clip real con el MCP | Mateo (pantalla: Claude) · 10:00 |
| 2 | Problema de nicho pero molesto | Colombianos que cobran en dólares y tienen que decidir cada mes cuánto cambiar, guardar para impuestos y pagar | Decirlo así, en una frase, al abrir el video | Juan Felipe · guion |
| 3 | Novedoso, no solo nuevo | El agente actúa en los momentos que importan (llega el pago, sube el dólar, vence un pago), no cada X horas | Nombrarlo en el pitch | Juan Felipe · guion |
| 4 | Hablar con jueces temprano | No lo hemos hecho | Mostrarle a un mentor o al equipo de Belo los 3 momentos wow (2 min) y anotar qué no entendió | Mateo · 10:00–10:30 |
| 5 | Construir algo difícil | 910 pruebas, montos con decimales exactos, máquina de estados, MCP, IA con barandales, recorrido guiado | Decir los números en el pitch ("910 pruebas automáticas") | Mateo · bloque de arquitectura |
| 6 | Que se entienda en 10 segundos | El titular del inicio ("Ahorra sin abrir otra app") ya no cuenta la historia | Titular y subtítulo nuevos + los 3 momentos en el inicio | Claude · antes de las 11:00 |
| 7 | Roles claros, cambios pequeños | Cada uno con su carpeta, commits pequeños, CI en cada push | Congelamiento a las 11:00 | Todos |
| 8 | Planear sistemas, no tareas | Arquitectura en el README y el documento maestro | Usar el diagrama del README en el video | Mateo · bloque de arquitectura |
| 9 | El camino de la demo primero | Corre de punta a punta en producción; la prueba `guion.test.ts` lo comprueba | Nada | — |
| 10 | 3 momentos wow | Existen, pero no estaban nombrados | Ver arriba: video e inicio alrededor de ellos | Juan Felipe · guion; Claude · inicio |
| 11 | Cada 45 min: "¿podemos hacer la demo ya?" | Hay recorrido guiado de 4 pasos en el chat | Correrlo a las 10:00, 10:45, 11:30, 12:15, 1:00, 1:45, 2:30 y 3:15 (2 min cada vez). Si algo falla, se arregla o se corta | Juan Felipe |
| 12 | Modo demo y planes B | Recorrido guiado, datos sembrados, chat web si falla WhatsApp, plantillas si falla la IA, plan B del clip de Belo | Verificar que WhatsApp responda; si no, se graba en el chat web | Wilson · 10:00 |
| 13 | No obsesionarse con una sola parte | Todo el camino funciona | Después de las 11:00 nadie mejora funciones: todos a video y pitch | Todos · 11:00 |
| 14 | Que el sponsor sea esencial | Sin Belo no hay operación: cotiza, confirma y aprueba en Belo | Mostrarlo en `/aprobar` y en el clip real | Claude · Mateo |
| 15 | Nada riesgoso en la última hora | Congelamiento a las 11:00 y envío a las 4:00 | Respetarlo | Todos |
| 16 | Cerca de los reps del sponsor | No lo hemos hecho | Preguntar a Belo si el flujo de aprobación con código es el que esperan y si hay forma de usar su MCP real en la demo | Mateo · 10:00 |
| 17 | Obsesionarse con el pitch | Guion v2 con cifras exactas | Escribirlo, cortarlo, cronometrarlo y ensayarlo dos veces, que suene natural | Todos · 12:30–2:30 |

## Horario

| Hora | Qué |
|---|---|
| 9:30 | Revisión hecha por Claude: producción responde (5 páginas en 200, saldo, dólar, tenis, contraseña, Netflix y resumen bien; 910 pruebas en verde). |
| 10:00 | Clip real de Belo (Mateo). WhatsApp en el teléfono (Wilson). Primera "¿podemos hacer la demo ya?" (Juan Felipe) |
| 10:00–10:30 | Mostrarle los 3 momentos a un mentor o a Belo y anotar lo que no se entienda (Mateo) |
| 11:00 | Congelamiento: solo arreglos pequeños y probados |
| 11:00–12:30 | Grabar los clips, dos tomas de cada uno (`docs/GUION.md`) |
| 12:30–2:30 | Editar el video (3:00 o menos), dos ensayos cronometrados, pasar el texto por `humanizer` |
| 4:00 | Enviar en HackRadar: demo, repo y video |
| 4:00–5:00 | Margen para imprevistos |
