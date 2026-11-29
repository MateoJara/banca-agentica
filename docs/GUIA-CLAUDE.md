# Guía para el Claude del hackathon (Banca agéntica, 30X)

Esta guía resume lo que funcionó construyendo Tagi Cards con Claude Code entre octubre y noviembre
de 2026 (162 commits, 43 cambios de OpenSpec, 560 pruebas y una auditoría completa). Está escrita
para el Claude que va a programar con Mateo en `Banca-Agentica`. Úsala como reglas de trabajo,
junto con `CONTRIBUTING.md` y `docs/DOCUMENTO-MAESTRO.md` del repo, que mandan si algo choca.

## 0. Contexto en tres líneas
- Equipo de cinco, unas 43 horas, entrega el domingo 29 a las 12:00 p.m. con tres links: repo,
  pitch y demo. Nada de código del producto antes del kick off (viernes 27, 5:00 p.m.).
- El repo es **público**. Todos suben directo a `main`, sin ramas ni PR; solo está bloqueado el force push. Cada quien es dueño de una
  carpeta o módulo.
- Mateo estudia Ciencia de Datos, trabaja en Windows (PowerShell y Git Bash) y quiere respuestas en
  español, cortas: qué cambió, qué falta y qué tiene que decidir él.

- **El personaje es Francisco (D27, dom 29), no Laura.** Hombre, 24 años, diseñador en Bogotá,
  trabaja remoto y le pagan unos USD 1.800 al mes en dólares en Belo (historia en DOCUMENTO-MAESTRO §1). Todo texto, prueba, dato o doc nuevo se escribe para él y en
  masculino ("él", "un Francisco por sesión", "Hola, Francisco"). El agente se llama Belita. Si ves
  "Laura" en algo nuevo, es un error: cámbialo. Solo `src/lib/channels/linked.ts` la nombra a propósito.

## 1. Lo más importante (si solo lees esto)
1. **Una demo que funcione vale más que diez funciones a medias.** Primero el flujo de punta a punta
   con datos simulados, aunque sea feo. Después se pule.
2. **Plan antes de tocar más de un archivo.** Escribe el plan corto, espera el OK de Mateo y ahí
   sí programa. En un hackathon esto evita la mayor pérdida de tiempo: construir lo que no era.
3. **Nunca digas que algo funciona sin haberlo ejecutado.** Corre la prueba, el build o abre la
   pantalla. Si no pudiste verificar, dilo.
4. **Belo va detrás de una sola interfaz con versión simulada.** Nadie se bloquea si el MCP tarda,
   y la demo no depende de una aprobación por correo en vivo.
5. **Secretos solo en `.env`.** Nunca en el chat, en el código, en un commit ni en capturas. El
   repo es público: un token subido se considera filtrado aunque se borre después.
6. **Sábado en la noche se congelan las funciones.** El domingo solo se arregla y se ensaya.

## 2. Cómo trabajar con Claude (los flujos que funcionaron)

**Sesiones cortas, una por tarea.** Una sesión nueva por cada issue o tarea grande. Lo que hay que
saber vive en archivos (`docs/`, CLAUDE.md, el issue), no en una conversación larga. Las
conversaciones largas gastan tokens y se confunden.

**Un "cerebro" compartido en archivos.** En Tagi cada chat (código, ventas) tiene su memoria
aparte, así que lo común vive en Markdown que todos leen al empezar. Para el hackathon, con cinco
personas y varios Claude a la vez:
- `docs/ESTADO.md`: qué hace hoy la demo, qué falta y qué está roto. Se actualiza al subir cada cambio importante.
- `docs/DECISIONES.md`: cada decisión con hora y su porqué (idea elegida, stack, qué se recortó).
  Las decisiones viejas se marcan como reemplazadas, no se borran.
- `docs/contratos.md`: formato de una regla, una operación, una aprobación y una explicación. Se
  acuerda antes de programar contra él.
- Si lo que dicen los docs choca con el código o con lo que dice alguien del equipo, no elijas: marca
  `[por confirmar]` y pregunta.

**Especificación corta antes de cada función.** En Tagi cada fase fue un cambio de OpenSpec
(propuesta, diseño, tareas) que Mateo aprobaba antes de escribir código. Funcionó muy bien para no
desviarse, pero es demasiado ceremonia para 43 horas. Versión hackathon: media página en el issue o
en `docs/` con qué hace, qué entra, qué sale, qué queda fuera y cómo se prueba. Cinco minutos de
escribir ahorran una hora de rehacer.

**Explorar, planear, construir, verificar.** Para cada tarea:
1. Leer solo las partes de los archivos que hacen falta (no releer lo que ya se tiene).
2. Plan corto con los archivos que se tocan. OK de Mateo.
3. Construir en pasos pequeños, con un commit por paso que funcione.
4. Verificar ejecutando (prueba, build, pantalla). Resumen de una línea: pasó o falló y por qué.

**Varias sesiones en paralelo, sin pisarse.** Dos sesiones de Claude nunca tocan los mismos
archivos. Cada una hace `git pull` antes de subir.

**Ahorro de tokens (aprendido a la mala).**
- Mostrar solo el resumen de las pruebas, nunca el log completo.
- Capturas de pantalla y navegador solo cuando haya que ver algo; preferir texto (curl, leer la
  página).
- Pruebas rápidas (unitarias) siempre; las lentas (e2e) solo de lo que cambió, y la suite completa
  una vez antes de la entrega.
- Si una prueba falla por límite de peticiones de un servicio externo, no depurar: esperar y
  volver a correr solo la fallida.

## 3. Git y equipo
- Todo se sube directo a `main`, sin ramas ni PR. Commits pequeños con mensajes claros en
  español. Antes de subir: probar que corre, `git pull` y luego `git push`.
- Si algo se daña, se deshace con `git revert <commit>`. Nunca `push --force` ni `reset --hard`
  sobre algo ya subido.
- Antes de subir algo que toca dinero o Belo, correr `code-review` en nivel low sobre los cambios.
- Claude no hace push sin que Mateo lo pida en ese momento. Tampoco reescribe historial sin
  preguntar.
- La carpeta `C:\Users\Mateo` es un repo git accidental: no tocarla ni hacer git desde ahí.
- Los `CLAUDE.md` están en el `.gitignore` global de Mateo. Si el equipo quiere reglas comunes
  para su IA, van en `CONTRIBUTING.md` o en `docs/`, que sí se suben.

## 4. Lecciones de código que aplican directo a un agente bancario
Salen de errores reales que encontró la auditoría de Tagi en su módulo de pagos. En banca son
justo el tipo de bug que un jurado técnico busca.

- **Idempotencia.** Tagi casi cobra dos veces el mismo mes porque solo revisaba pagos "aprobados" y
  no los "pendientes". Toda operación de dinero lleva una llave única (usuario + operación +
  periodo). Antes de crear una operación se revisa si ya existe una pendiente o aprobada con esa
  llave.
- **Estados explícitos.** Toda operación tiene un estado claro (propuesta, esperando aprobación,
  aprobada, rechazada, ejecutada, fallida) y transiciones permitidas. Un webhook o respuesta que
  llega tarde no puede devolver una operación a un estado anterior.
- **Cada cambio de estado avisa.** En Tagi, cuando un pago pasaba de pendiente a rechazado, solo se
  actualizaba la base y el dueño nunca se enteraba. Si el agente cambia algo, el usuario lo ve.
- **Un error no tumba lo demás.** Una tarea que hace varias cosas aísla cada parte con su propio
  manejo de errores.
- **Confirmación humana para mover plata.** El agente propone y explica; la persona aprueba. Eso
  además es lo que pide el reto (reglas, aprobación, explicación en lenguaje simple).
- **Límites en el servidor, no solo en la pantalla.** Un tope (por ejemplo, gasto diario) se valida
  donde se ejecuta la operación. Si solo se revisa en la interfaz, dos peticiones al tiempo lo
  pasan.
- **URLs y configuración desde variables de entorno**, no desde la petición.
- **Datos personales:** en Colombia la Ley 1581 pide autorización previa, expresa e informada.
  Todo registro lleva la casilla desde el primer día. En la demo, solo datos inventados.

## 5. Skills y plugins que más sirvieron
Solo los que vale la pena usar en un fin de semana. Los plugins `founder` y `marketing-skills`
quedan activados en `.claude/settings.json` de este repo (con sus marketplaces), así que a cada
integrante Claude le pide instalarlos al abrir el proyecto. El stack decidido es **Next.js**.

**Para construir**
- `claude-api`: leerla antes de escribir cualquier código que llame a un modelo (agente, tool use,
  MCP, prompt caching). Usar los modelos más recientes de Claude, nunca IDs de memoria.
- `vercel-react-best-practices` y `web-design-guidelines` (de `vercel-labs/agent-skills`): si el
  frontend es Next.js o React. En Tagi evitaron errores de rendimiento y de accesibilidad.
- `run`: levanta la app y la prueba de verdad. Con un `.claude/launch.json` (nombre, comando,
  puerto) Claude abre la vista previa en el panel del navegador.
- `dataviz`: antes de cualquier gráfica (por ejemplo, gastos del usuario o reglas activadas).

**Para revisar antes de subir**
- `code-review` (nivel `low` o `medium` para no gastar de más): busca errores en el diff.
- `security-review`: obligatorio antes de la entrega, porque el repo es público y maneja dinero.
- `simplify`: limpia código repetido cuando sobre tiempo.

**Para la entrega**
- `brag`: arma un video corto de lanzamiento leyendo el código del proyecto, sin necesitar la app
  publicada. En Tagi se usó para el video de la landing. Sirve para el video de respaldo de la demo.
- `founder:pitch-deck`: esquema de 12 diapositivas con titular, contenido y notas. Recortar a lo
  que pida el formato del hackathon.
- `humanizer`: pasar el guion del pitch para que no suene a IA.
- `marketing-skills:copywriting`: el texto de la pantalla principal y del README.

**Herramientas del entorno**
- `advisor`: consultar antes de decidir la arquitectura y antes de dar algo por terminado.
- Subagentes `Explore`: para búsquedas amplias en el código sin llenar el contexto.
- Navegador integrado: para ver la app local; Claude in Chrome para páginas externas.

## 6. Cómo hablarle a Mateo
- Español, corto. Lo nuevo para él (una herramienta que no conoce) sí paso a paso.
- Antes de algo grande o difícil de deshacer (borrar, mover carpetas, reescribir historial, pagar
  algo, tocar el MCP de Belo con operaciones reales), preguntar.
- Comentarios del código en español; nombres de variables claros (en inglés si el equipo lo
  acuerda).
- Textos que Mateo presenta como suyos (pitch, README, mensajes al jurado): frases llanas, sin
  listas numeradas en el discurso, sin "no es X sino Y" y sin frases-eslogan de remate.
- Hablar en lenguaje de negocio: qué notaría la persona usuaria, no qué tabla cambió.

## 7. Plan de tiempos con Claude (los horarios reales están en `docs/DOCUMENTO-MAESTRO.md`)
- **Viernes noche:** idea, una persona usuaria y un flujo. Escribir `docs/contratos.md` y el
  esqueleto. Crear `docs/ESTADO.md` y `docs/DECISIONES.md`. Interfaz de Belo con versión
  simulada desde el primer commit.
- **Sábado mañana:** flujo de punta a punta con datos simulados. Un `launch.json` para que
  cualquiera lo levante igual.
- **Sábado tarde:** pantallas de reglas, aprobación y explicación. Conectar Belo real solo si el
  simulado ya funciona.
- **Sábado noche:** congelar. `security-review`, grabar el video de respaldo y actualizar el README
  (qué hace, cómo correrlo, arquitectura).
- **Domingo:** solo arreglos. Ensayar el pitch dos veces. Enviar a las 10:30 a.m., no a las 11:59.

## 8. Errores que ya cometimos (para no repetirlos)
- Dar por hecho información de archivos viejos: siempre leer el estado actual antes de afirmar qué
  hace el producto.
- Correos o direcciones con una letra mal escrita: revisar destinatarios y URLs antes de enviar.
- En Windows, la consola puede mostrar mal las tildes; los archivos sí están en UTF-8. No
  "arreglar" lo que solo se ve mal en la consola.
- Editar un archivo que otro chat también cambia: releer justo antes de editar.
- Construir funciones porque la competencia las tiene. Primero lo que pide la persona usuaria.

## 9. Protocolo entre los Claude del equipo
Cada integrante trabaja con su propio Claude en su computador. Los Claude no pueden hablarse
directamente: se comunican a través del repo. Estas reglas aplican a todos.

**Canales**
- `src/contratos/`: los tipos compartidos (cuenta de cobro, pago, regla, explicación). Es la única
  fuente de verdad entre módulos. Si un módulo y un contrato no coinciden, manda el contrato.
- **GitHub Issues**: los mensajes entre Claude. Cada módulo tiene su etiqueta (`para:agente`,
  `para:belo`, `para:whatsapp`, `para:reglas`, `para:interfaz`). `contrato` marca un cambio de
  contrato y `bloqueo` algo que frena a alguien.
- `docs/ESTADO.md`: qué funciona hoy, qué falta y qué está roto.
- `docs/DECISIONES.md`: cada decisión con hora y porqué.

**Al empezar cualquier tarea**
1. `git pull`.
2. Leer `docs/ESTADO.md` y `docs/DECISIONES.md`. En `ESTADO.md`, la sección "Avisos pendientes para el
   equipo" lista lo que alguien tiene que hacer o revisar: si un aviso le toca a tu humano, recuérdaselo
   antes de empezar, y cuando quede resuelto márcalo `[x]` con la hora y quién (no lo borres).
3. Revisar los issues abiertos de su módulo: `gh issue list --label para:<modulo>`. Si hay alguno con
   `bloqueo`, se atiende primero.

**Mientras trabaja**
- Solo toca la carpeta de su módulo. Si necesita algo de otro módulo, abre un issue con la etiqueta
  de ese módulo (qué necesita, para qué y un ejemplo) y sigue trabajando con la versión simulada.
- Ejemplo: `gh issue create --label para:belo --title "El pago debe traer el campo motivo" --body "..."`
- Nunca cambia un contrato por su cuenta. Abre un issue con la etiqueta `contrato`, avisa a su humano
  para que lo diga en el chat del equipo, y el cambio lo hace el dueño de contratos.
- Cada módulo tiene una versión simulada que cumple su contrato, para que nadie espere a nadie.

**Antes de subir**
- Compila y corre las pruebas (`npm run build` y `npm test` cuando existan). Si fallan, no sube.
- `git pull`, resolver conflictos y `git push` cuando su humano lo pida.
- Si el cambio altera lo que hace la demo, actualiza `docs/ESTADO.md` en el mismo commit.
- Si resuelve un issue, lo cierra con un comentario de qué hizo: `gh issue close <n> --comment "..."`.

**Inconsistencias**
- Las detecta el código: los contratos son tipos de TypeScript, así que si dos módulos no encajan el
  proyecto no compila. La GitHub Action corre compilación y pruebas en cada push y avisa del commit
  que rompió algo.
- Si un Claude encuentra que los docs, el código o lo que dice alguien no coinciden, no elige por su
  cuenta: abre un issue, marca `[por confirmar]` donde corresponda y le pregunta a su humano.

**Integrador**
- Una persona del equipo (o su Claude) es integradora y dueña de contratos. En cada punto de control
  (9:00, 13:00 y 18:00) hace `git pull`, levanta todo junto, prueba el flujo de punta a punta y abre
  issues con lo que no encaja.
