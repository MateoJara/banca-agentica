// Punto de entrada del agente para los canales (web y WhatsApp).
// Conecta el router con los módulos reales; el router en sí no conoce a Belo.
import type { InboundMessage, Proposal } from '@/contratos';
import { approvalCard, proposalCard } from './card-builders';
import { setReplyCard } from './card-slot';
import { explainProposal, type YieldRates } from './explainer';
import { getNotifier, type NotifyResult } from './notifier';
import { getBelo } from '@/lib/belo';
import { getRules } from '@/lib/rules/store';
import { analyzeInvoice } from '@/lib/invoices';
import { getOrchestrator } from '@/lib/orchestrator';
import { explainAnswer, explainWhy } from './explainer';
import { interpret } from './interpreter';
import { llmFromEnv } from './llm';
import { handleMessage, type RouterDeps } from './router';

export { formatMoney } from './router';
// Avisos proactivos: otros módulos llaman getNotifier().notify(userId, texto)
export { getNotifier, resetNotifier } from './notifier';
export { explainProposal, explainResult, explainAnswer } from './explainer';

function realDeps(): RouterDeps {
  return {
    async getBalances(userId) {
      const balances = await getBelo().getBalances(userId);
      return balances.map((b) => ({ amount: b.available, currency: b.currency }));
    },
    // Colchón de la regla de saldo ocioso activa (la que Laura editó en /reglas). Sin regla, 0.
    async getCushion(userId) {
      const rule = getRules(userId).find((r) => r.type === 'idle_balance' && r.active);
      return rule?.params.cushion ?? '0';
    },
    // Orquestador compartido (issue #7, P2)
    async answerProposal(userId, option) {
      const res = await getOrchestrator().answerProposal(userId, option);
      if (res.kind === 'awaiting_approval') setReplyCard(approvalCard(res.proposal, res.operation));
      return explainAnswer(res);
    },
    async explainLatest(userId) {
      const p = getOrchestrator().latestProposal(userId);
      return p ? explainWhy(p) : undefined;
    },
    async getGoals(userId) {
      return getOrchestrator().getGoals(userId);
    },
    // H-36 (#15): "mándale…" y "divide…". La propuesta va en la respuesta misma del chat, por eso no se
    // llama a announceProposal: si no, Laura la recibiría dos veces por WhatsApp.
    async proposeTransfer(userId, cmd) {
      const res = await getOrchestrator().proposeTransfer(userId, cmd);
      if (res.kind === 'proposed') setReplyCard(proposalCard(res.proposal));
      return res;
    },
    async getRules(userId) {
      return getRules(userId);
    },
    card: setReplyCard,
    // Cuentas de cobro pegadas (issue #20): reglas fijas, con IA solo si las reglas no alcanzan
    analyzeInvoice: (text: string) => analyzeInvoice(text, { llm }),
    ...(llm ? { interpret: (text: string) => interpret(text, llm) } : {}),
  };
}

// IA opcional (LLM_PROVIDER=gemini). Sin llave, el agente funciona igual con regex.
const llm = llmFromEnv();

/**
 * Avisa a la persona de una propuesta nueva (web + WhatsApp), con las tasas de Belo de ese momento.
 * Lo llama quien crea la propuesta (vigía → motor → orquestador). Nunca lanza error por WhatsApp.
 */
export async function announceProposal(p: Proposal): Promise<NotifyResult> {
  let rates: YieldRates | undefined;
  try {
    const balances = await getBelo().getBalances(p.userId);
    rates = Object.fromEntries(balances.map((b) => [b.currency, b.yield.rate]));
  } catch {
    rates = undefined; // sin tasas, la plantilla omite esa línea
  }
  return getNotifier().notify(p.userId, explainProposal(p, rates).short, proposalCard(p, rates));
}

/** Responde un mensaje ya normalizado. `msg.from` debe ser el id de usuario (p. ej. LAURA_ID). */
export function replyTo(msg: InboundMessage): Promise<string> {
  return handleMessage(msg, realDeps());
}
