# Clip real de Belo (H-04)

Lo graba Mateo (P1) antes de las 11:30 p.m. del sábado. Va en el bloque C4 del video (1:55-2:20,
`docs/GUION.md`). Dura unos 40 segundos en bruto; en el video quedan unos 20.

**Para qué.** Toda la demo corre sobre el Belo simulado. El clip muestra una operación **real** con el
MCP de Belo, con los mismos pasos que imita la app: cotización, aprobación de la persona dentro de
Belo y estado final. Suma al criterio "viabilidad de implementación" (20%).

**Qué se hace.** Una transferencia por belotag de **1.000 COLt** desde la cuenta de Mateo a la de
otra persona del equipo. Por belotag no hay comisión ni mínimo (`docs/belo-mcp.md`). Se hace con
Claude Desktop, que es donde funciona el MCP (desde Claude Code da 403).

## Antes de grabar (10 min)

- [ ] **Quién recibe:** una persona del equipo con cuenta de Belo verificada. Anotar su belotag
      (`@...`) y confirmar con ella que es el correcto.
- [ ] **Saldo:** la cuenta de Mateo tiene al menos 1.000 COLt disponibles.
- [ ] **Permiso "Operar" en el conector de Belo:** en Claude Desktop → Configuración → Conectores →
      Belo, activar "Operar" (hasta ahora solo estaba "Consultar"). Al terminar el clip se puede
      volver a dejar solo en "Consultar".
- [ ] **Pantalla limpia:** cerrar pestañas y notificaciones. En el video **no** pueden verse el
      correo completo de Mateo, el código de aprobación ni saldos grandes. Si aparecen, se tapan en
      la edición.
- [ ] **Grabador:** Windows + Alt + R (Xbox Game Bar) o la herramienta que use P4 para los clips.

## Mensaje para Claude Desktop

Pegar tal cual en una conversación nueva de Claude Desktop con el conector de Belo activo
(cambiar el belotag):

```text
Vamos a grabar una demo corta para un hackathon. Quiero hacer una transferencia real y pequeña por Belo.

1. Muéstrame mi saldo disponible en COLt.
2. Revisa en las redes de transferencia que BELOTAG no cobra comisión para COLt.
3. Prepara (solo preview, sin confirmar) una transferencia de 1000 COLt por BELOTAG a @BELOTAG_DEL_COMPAÑERO.
4. Muéstrame la cotización en una tabla corta: destinatario, monto, comisión, cuánto sale de mi saldo y cuándo vence.
5. Espera a que yo te diga "confirmo" antes de ejecutarla.
Después de confirmar, consulta el estado de la transacción hasta que quede en success o failed y dímelo en una línea.
```

## Guion del clip (lo que se graba)

1. Claude Desktop muestra el saldo y la cotización (destinatario, 1.000 COLt, comisión 0, vence en
   15 min). **Pausa de 2 s en la tabla**, que es lo que se ve en el video.
2. Revisar la tabla antes de escribir nada: el belotag es el del compañero, el monto es 1.000 COLt,
   la comisión es 0 y sale solo de COLt. Si algo no cuadra, **no confirmar**: cancelar y repetir.
3. Escribir "confirmo".
4. La operación queda esperando la aprobación de Mateo **dentro de Belo** (link y código al correo,
   o la app de Belo, según lo que pida Belo). Aprobar ahí. El código no se escribe en Claude.
5. Volver a Claude Desktop: "¿cómo quedó la transacción?" → estado `success`.
6. (Opcional, 3 s) El compañero muestra en su app de Belo que le llegaron los 1.000 COLt.

## Qué se dice encima (P1, bloque C4)

Texto de `docs/GUION.md`: "Esto corre sobre lo que Belo ofrece hoy. Usamos su MCP para leer saldos y
movimientos y para crear la operación, y la aprobación es la misma de Belo, con link y código. Esta
transferencia es real."

## Si algo falla

- **Belo no deja operar** (permiso, 403, cuenta sin verificar): se usa el plan B del guion, que es
  la pantalla de aprobación simulada con la frase de plan B. No se pierde más de 30 min intentándolo.
- **La transacción queda en `failed`:** se graba igual hasta ese punto, se revisa el motivo con
  `belo_get_transaction` y se reintenta una sola vez.
- **Se vence la cotización (15 min):** se pide un preview nuevo. Una confirmación vieja no sirve para
  un monto nuevo.

## Reglas que no se rompen

- Solo 1.000 COLt, solo al belotag del compañero que confirmó en persona.
- Nada se confirma sin revisar la tabla de la cotización.
- El código de Belo nunca se escribe en Claude ni en el chat, y nunca sale en el video.
- No se sube al repo nada de la cuenta real (capturas, belotags reales, correos).

## Clip grabado (dom 29, 10:07 a.m.)

Mateo tiene la grabación de pantalla (2:36, fuera del repo). Transferencia real de 1.000 COLt por BELOTAG al
compañero, sin comisión, terminada en `success`.

En Belo real la aprobación no es en el teléfono: el botón "Aprobar en belo" abre una página de Belo
(`bifrost.belo.app`) que pide un código de 6 caracteres enviado al correo. Es el mismo paso que imita
nuestro `/aprobar`, así que en el video se pueden poner lado a lado.

Cortes para el video (8 a 12 s en total, acelerado si hace falta):

| Desde | Hasta | Qué se ve | Usar |
|---|---|---|---|
| 0:18 | 0:24 | Tarjeta de Belo "Tu agente te pide aprobar esta operación", 1.000 COLt | Sí |
| 0:26 | 0:38 | Pestaña de GitHub y selector de cuenta de Google con el correo de Mateo | **No** (datos personales) |
| 0:44 | 0:58 | Primer intento: se ve el código mientras se escribe | **No** |
| 1:36 | 1:42 | Página de Belo "Tu agente te pide aprobar" (segundo intento, el bueno). Difuminar el nombre del destinatario | Sí |
| 1:44 | 1:54 | Se escribe el código del correo | Solo con el código difuminado (o se corta) |
| 1:56 | 1:58 | "Listo. Volvé a la conversación." | Sí |
| 2:20 | 2:30 | Desktop: "Estado: success" | Sí, difuminando la referencia y el nombre |
