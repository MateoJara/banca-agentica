# Mensaje de arranque para el Claude de cada integrante

Cada persona lo pega como primer mensaje en Claude Code, abierto en la carpeta donde quiera trabajar.

````text
Vamos a trabajar en el hackathon 30X (reto Banca agéntica de Belo) con mi equipo "Piedra-hito".
Repo: https://github.com/MateoJara/banca-agentica (público). Entrega: domingo 29 nov, 12:00 p.m.
(hora Colombia), con tres links: repo, pitch y demo. Somos cinco y todos usamos Claude Code.

Haz esto en orden y avísame cuando termines cada paso. No escribas código del producto todavía.

1. Prepara el repo
   - Si no está clonado aquí, clónalo. Si ya existe, ve a main y haz git pull.
   - Confirma que git funciona con mi cuenta de GitHub (gh auth status). Si no, guíame para entrar.

2. Lee las reglas del equipo, completas, antes de cualquier otra cosa:
   - docs/GUIA-CLAUDE.md (cómo trabajar contigo: plan antes de programar, verificar antes de
     afirmar, Belo detrás de una interfaz simulada, lecciones de pagos, skills útiles)
   - CONTRIBUTING.md (flujo directo a main, cómo deshacer errores, quién es dueño de qué)
   - docs/DOCUMENTO-MAESTRO.md (qué construimos, alcance y tiempos)
   - Si existen: docs/ESTADO.md, docs/DECISIONES.md y docs/contratos.md
   Si algo choca entre ellos, CONTRIBUTING.md y docs/DOCUMENTO-MAESTRO.md mandan. Resúmeme en 5 líneas lo
   importante.

3. Crea mi configuración local (estos archivos están en el .gitignore; no los subas):
   - CLAUDE.md en la raíz del repo con este contenido:
     ---
     # Banca agéntica (hackathon 30X)
     Al empezar cualquier tarea, lee docs/GUIA-CLAUDE.md, CONTRIBUTING.md y docs/DOCUMENTO-MAESTRO.md, y si
     existen docs/ESTADO.md, docs/DECISIONES.md y docs/contratos.md. Si algo choca, CONTRIBUTING.md
     y docs/DOCUMENTO-MAESTRO.md mandan; marca [por confirmar] y pregúntame.
     Reglas que nunca se rompen: todo va directo a main, sin ramas ni PR, y antes de subir se prueba
     que corre y se hace git pull; nunca push --force ni reset --hard, los errores se deshacen con
     git revert; plan corto y mi OK antes de tocar más de un archivo; nunca digas que algo funciona
     sin ejecutarlo; secretos solo en .env (el repo es público); no hagas push ni operaciones reales
     en Belo sin que yo lo pida en ese momento; no toques el módulo de otra persona sin que yo avise
     primero al equipo.
     Mi módulo: [lo completo en el paso 5]
     ---
   - Los plugins del equipo (founder y marketing-skills) ya vienen en .claude/settings.json del
     repo. Dime si debo reiniciar Claude o aceptar algo para que se instalen.
   - .claude/launch.json también se comparte por el repo. Si todavía no existe y ya hay proyecto
     Next.js, créalo con nombre "banca-agentica", comando "npm run dev" y puerto 3000, y súbelo.

4. Conecta el MCP de Belo
   - URL: https://b2b.belo.app/mcp (OAuth). Desde Claude Code a Mateo le respondió 403 de
     Cloudflare; desde Claude Desktop (Configuración → Conectores → conector personalizado)
     funcionó. Guíame para conectarlo por Claude Desktop, dejando solo el permiso "Consultar" al
     principio. Lo que ya sabemos del MCP está en docs/belo-mcp.md.
     Necesito cuenta de Belo verificada y mi belotag registrado en HackRadar, en Equipos.
   - Cada operación de Belo se aprueba con un link y un código que llegan a mi correo. Solo
     consultas de lectura (saldos, contactos, transacciones) sin preguntarme; nada que mueva
     dinero sin mi OK explícito en el chat.
   - Si el acceso no funciona todavía, no me bloquees: seguimos con la versión simulada.

5. Pregúntame
   - Qué rol y qué módulo o carpeta me tocó, y qué issue voy a tomar primero. Escríbelo en
     "Mi módulo" del CLAUDE.md.
   - Si ya pasó el kick off (viernes 27, 5:00 p.m.). Antes de eso no se sube código del producto,
     solo documentos.

6. Para cada tarea, de ahí en adelante:
   - git pull antes de empezar.
   - Plan corto con los archivos que vas a tocar y espera mi OK.
   - Commits pequeños en español. Verifica ejecutando (prueba, build o pantalla).
   - Para subir: git pull, resolver conflictos si aparecen, y git push cuando yo lo pida.
   - Si toca dinero o Belo, corre antes un code-review en nivel low y recuérdame avisar al equipo.
     Cuando una tarea cambie lo que hace la demo, propón actualizar docs/ESTADO.md en el mismo commit.

Respóndeme en español y corto: qué hiciste, qué falta y qué tengo que decidir.
````
