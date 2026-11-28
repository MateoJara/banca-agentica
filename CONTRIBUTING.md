# Cómo trabajamos

Somos cinco y tenemos unas 43 horas. Estas reglas existen para no pisarnos y para que `main` siempre tenga algo que se pueda mostrar.

## Ramas

- `main` siempre funciona. Nadie sube directo a `main`.
- Cada tarea va en su propia rama: `feat/<tema>`, `fix/<tema>` o `docs/<tema>`. Ejemplo: `feat/pantalla-aprobacion`.
- Ramas cortas: si una rama lleva más de 3 o 4 horas sin unirse, se parte en pedazos más pequeños.

## Flujo de una tarea

1. Toma un issue del tablero (o créalo) y asígnatelo.
2. `git switch main && git pull` y luego `git switch -c feat/<tema>`.
3. Haz commits pequeños con mensajes claros: `agrega límite diario al agente de pagos`.
4. Antes de abrir el PR: `git pull origin main` y resuelve conflictos en tu rama.
5. Abre el Pull Request con la plantilla. No hace falta aprobación: si funciona y no rompe nada, lo unes tú mismo con squash.
6. Pide que otra persona lo revise solo si toca dinero, la conexión con Belo o los contratos de `docs/`. Para lo demás, basta una revisión rápida con Claude (`code-review` en nivel low) antes de unir.

## Para no chocar

- Cada persona es dueña de una carpeta o módulo. Si necesitas tocar el de otro, avísale primero en el chat.
- Los contratos entre partes (formato de una regla, de una operación, de una explicación) se acuerdan por escrito en `docs/` antes de programar contra ellos.
- Las llamadas a Belo van detrás de una sola interfaz con una versión simulada. Así nadie se queda bloqueado si el acceso al MCP se demora.
- Nunca se suben llaves ni tokens. Van en `.env`, que está en el `.gitignore`. El repositorio es público.

## Sincronización

- Puntos de control cortos (10 minutos, de pie): viernes al cierre del kick off, sábado 9:00 a.m., 1:00 p.m. y 6:00 p.m., domingo 8:00 a.m.
- En cada punto: qué terminé, en qué sigo, qué me bloquea.
- Si algo te bloquea más de 30 minutos, dilo en el chat de una vez.
