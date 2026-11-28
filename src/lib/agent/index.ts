// Punto de entrada del agente para los canales (web y WhatsApp).
// Conecta el router con los módulos reales; el router en sí no conoce a Belo.
import type { InboundMessage } from '@/contratos';
import { getBelo } from '@/lib/belo';
import { interpret } from './interpreter';
import { llmFromEnv } from './llm';
import { handleMessage, type RouterDeps } from './router';

export { formatMoney } from './router';
// Avisos proactivos: otros módulos llaman getNotifier().notify(userId, texto)
export { getNotifier } from './notifier';
export { explainProposal, explainResult, explainAnswer } from './explainer';

function realDeps(): RouterDeps {
  return {
    async getBalances(userId) {
      const balances = await getBelo().getBalances(userId);
      return balances.map((b) => ({ amount: b.available, currency: b.currency }));
    },
    // [por confirmar] Colchón fijo de Laura (docs/contratos.md, regla idle_balance) hasta que P2
    // guarde las reglas; entonces se lee de la regla activa de la persona.
    async getCushion() {
      return '300000';
    },
    // answerProposal y explainLatest llegan con getOrchestrator() (issue #7, P2)
    ...(llm ? { interpret: (text: string) => interpret(text, llm) } : {}),
  };
}

// IA opcional (LLM_PROVIDER=gemini). Sin llave, el agente funciona igual con regex.
const llm = llmFromEnv();

/** Responde un mensaje ya normalizado. `msg.from` debe ser el id de usuario (p. ej. LAURA_ID). */
export function replyTo(msg: InboundMessage): Promise<string> {
  return handleMessage(msg, realDeps());
}
