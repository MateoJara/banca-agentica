# Cómo trabajamos

Somos cinco y tenemos unas 43 horas. El flujo es lo más simple posible: todos trabajamos sobre `main` y subimos directo, sin ramas ni Pull Requests.

## Flujo de una tarea

1. Antes de empezar: `git pull`.
2. Haz el cambio y pruébalo. Si no corre en tu computador, no se sube.
3. Commits pequeños con mensajes claros: `agrega límite diario al agente de pagos`.
4. Para subir: `git pull` (trae lo de los demás y resuelve conflictos si aparecen) y luego `git push`.
5. Sube seguido, cada vez que algo funcione. Entre más tiempo pase sin subir, más grandes son los conflictos.

## Si algo se daña

- Se deshace con `git revert <commit>`. Eso crea un commit nuevo que anula el malo y no le borra nada a nadie.
- **Nunca** `git push --force` ni `git reset --hard` sobre algo ya subido. GitHub bloquea el force push en `main` para que nadie borre el trabajo de otro por accidente.
- Si no sabes cuál commit fue, `git log --oneline` muestra la lista. También le puedes pedir a Claude que lo encuentre y lo revierta.

## Para no chocar

- Cada persona es dueña de una carpeta o módulo. Si necesitas tocar el de otro, avísale primero en el chat.
- Antes de cambiar algo que toca la plata, la conexión con Belo o los contratos de `docs/`, avísale al equipo en el chat.
- Los contratos entre partes (formato de una regla, de una operación, de una explicación) se acuerdan por escrito en `docs/` antes de programar contra ellos.
- Las llamadas a Belo van detrás de una sola interfaz con una versión simulada. Así nadie se queda bloqueado si el acceso al MCP se demora.
- El personaje de la demo es **Francisco** (antes Laura, D27). Todo cambio nuevo se escribe para él y en masculino; el agente se llama Belita.
- Nunca se suben llaves ni tokens. Van en `.env`, que está en el `.gitignore`. El repositorio es público.

## Cómo se coordinan los Claude

Cada uno trabaja con su Claude y se comunican por el repo. El detalle está en `docs/GUIA-CLAUDE.md`, sección 9.

- Los tipos compartidos viven en `src/contratos/` y mandan sobre todo lo demás. Solo los cambia el dueño de contratos, después de un issue con la etiqueta `contrato`.
- Para pedirle algo a otro módulo se abre un issue con su etiqueta (`para:agente`, `para:belo`, `para:whatsapp`, `para:reglas`, `para:interfaz`). Mientras tanto se trabaja con la versión simulada.
- Una GitHub Action compila y corre las pruebas en cada push. Si se pone en rojo, quien la rompió la arregla antes de seguir con otra cosa.
- El integrador prueba todo junto en cada punto de control y abre issues con lo que no encaja.

## Sincronización

- Puntos de control cortos (10 minutos, de pie): viernes al cierre del kick off, sábado 9:00 a.m., 1:00 p.m. y 6:00 p.m., domingo 8:00 a.m.
- En cada punto: qué terminé, en qué sigo, qué me bloquea.
- Si algo te bloquea más de 30 minutos, dilo en el chat de una vez.
