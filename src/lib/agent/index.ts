// Punto de entrada del agente para los canales (web y WhatsApp).
// Conecta el router con los módulos reales; el router en sí no conoce a Belo.
import type { InboundMessage } from '@/contratos';
import { getBelo } from '@/lib/belo';
import { handleMessage, type RouterDeps } from './router';

export { formatMoney } from './router';

function realDeps(): RouterDeps {
  return {
    async getBalances(userId) {
      const balances = await getBelo().getBalances(userId);
      return balances.map((b) => ({ amount: b.available, currency: b.currency }));
    },
    // answerProposal llega cuando exista el orquestador (P2)
  };
}

/** Responde un mensaje ya normalizado. `msg.from` debe ser el id de usuario (p. ej. LAURA_ID). */
export function replyTo(msg: InboundMessage): Promise<string> {
  return handleMessage(msg, realDeps());
}
