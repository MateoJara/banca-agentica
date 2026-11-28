# MCP de Belo: lo que encontramos

Lo probamos el 27 de noviembre, antes del kick off, con una cuenta del equipo y solo con el permiso "Consultar".

## Cómo conectarse

- URL: `https://b2b.belo.app/mcp`, con autenticación OAuth (el cliente se registra solo).
- **Desde Claude Code en Windows nos respondió 403 de Cloudflare.** Desde Claude Desktop, en Configuración → Conectores → conector personalizado, funcionó a la primera.
- Para que el MCP te deje entrar necesitas una cuenta de Belo verificada y que tu correo esté dado de alta para la hackathon.

## Herramientas de solo lectura (permiso Consultar)

| Herramienta | Qué devuelve |
|---|---|
| `belo_get_balances` | Saldo disponible por moneda, tasa de rendimiento anual (`yield.rate`) y lo ganado (`earned`). |
| `belo_list_vaults` / `belo_get_vault` | Alcancías con nombre, meta, saldo y rendimiento. **El MCP no puede meter ni sacar plata de una alcancía.** |
| `belo_list_transactions` / `belo_get_transaction` | Historial con filtros por fecha, moneda y tipo (`deposit`, `withdrawal`, `swap`, `transfer`, `pix_payout`). Sirve para consultar el estado después de confirmar una operación. |
| `belo_get_transfer_networks` | Redes por moneda con su mínimo y su comisión. BELOTAG (de Belo a Belo) no tiene comisión ni mínimo. |
| `belo_list_contacts` / `belo_get_contact` | Libreta de contactos con su tipo de dirección. |
| `belo_get_deposit_addresses` | Direcciones para fondear la cuenta. |
| `belo_get_pix_payout_price` / `belo_find_pix_recipient` | Precio y titular para un retiro por pix (Brasil). |

## Herramientas para operar (permiso Operar, todavía sin probar)

Las descripciones mencionan `belo_preview_transfer`, `belo_preview_pix_payout` y un paso de confirmación. El flujo es pedir una cotización (preview), que la persona apruebe en el link de Belo con un código que le llega al correo, y después consultar el estado. La transacción pasa por `awaiting_approval` y `pending` antes de quedar en `success` o `failed`. El link vence a los 15 minutos.

## Monedas

BTC, ETH, USDT, USDC, SOL y tokens de moneda local: ARGt, BRAt, MEXt, CHLt, **COLt (peso colombiano)**, BOLt y PERt. Casi todas dan rendimiento por el solo hecho de tenerlas. Ese día COLt pagaba alrededor de 14% anual y USDT 10% con la promoción incluida.

## Reglas del API que debemos respetar

- Los montos llegan como texto decimal (`"0.000000"`). Nunca convertirlos a float; hay que usar Decimal.
- Antes de transferir hay que consultar `belo_get_balances` para saber cuánto hay disponible, y `belo_get_transfer_networks` para revisar los mínimos.
- A la persona se le explica en términos de producto (a quién, cuánto, a qué precio, por qué red), nunca con los campos tal cual vienen.

## Qué significa para el proyecto

- **El control humano ya viene incluido:** Belo no ejecuta nada sin el código. Nuestro aporte va antes (reglas, límites, presupuesto) y después (la explicación).
- **Para la demo, lo más fácil es una transferencia por belotag entre dos cuentas del equipo** (sin comisión ni mínimo) o una conversión de moneda. Alguien tiene que fondear su cuenta con un monto pequeño.
- **No sirve una idea basada en mover plata a alcancías**, porque el MCP no lo permite. Lo que sí se puede es "ahorrar" convirtiendo a una moneda que rinde, por ejemplo de COLt a USDT.
- **Hay que tener una versión simulada (mock)** con estas mismas formas de respuesta, para desarrollar sin depender de la conexión.
- **No guardamos datos reales de cuentas en el repositorio**, porque es público.
