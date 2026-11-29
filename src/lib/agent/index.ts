// Punto de entrada del agente para los canales (web y WhatsApp).
// Conecta el router con los módulos reales; el router en sí no conoce a Belo.
import Decimal from 'decimal.js';
import type { InboundMessage, Proposal } from '@/contratos';
import { approvalCard, proposalCard } from './card-builders';
import { setReplyCard } from './card-slot';
import { explainProposal, supersededLines, type YieldRates } from './explainer';
import { getNotifier, resetNotifier as resetConversation, type NotifyResult } from './notifier';
import { AGENT_OP_PREFIX, getBelo, getBeloMock } from '@/lib/belo';
import { setAsideByCurrency } from '@/lib/engine/goals';
import { buildSummary } from '@/lib/engine/summary';
import { nowIso } from '@/lib/watcher/clock';
import { franciscoSeed } from '@/lib/db/seed-data';
import { analyzeInvoice } from '@/lib/invoices';
import { analyzeInvoicePhoto, type Photo } from '@/lib/invoices/photo';
import { invoicePhotoReply } from './invoice-chat';
import { getOrchestrator, franciscoBills, franciscoRules } from '@/lib/orchestrator';
import { describeRules } from '@/lib/rules/describe';
import { EDITABLE } from '@/lib/rules/edit';
import { currentValues, getRules, updateRules } from '@/lib/rules/store';
import { runTool, type ToolCommand, type ToolDeps } from './tools';
import { categoryReply, type CategoryChatDeps } from './category-chat';
import { addCategory, addKeywords, getCategories, removeCategory, updateCategory } from '@/lib/dashboard/category-store';
import { getDashboard } from '@/lib/dashboard/data';
import { explainAnswer, explainWhy, reminderSavedText, summaryText } from './explainer';
import { CONVERSATION_TIMEOUT_MS, converse, WHATSAPP_CONVERSATION_TIMEOUT_MS } from './conversation';
import { interpret } from './interpreter';
import { contactsReply } from './contacts-list';
// Registra el paso a Supabase (movimientos, bitácora y metas) después de cada guardado, también cuando la
// petición llega solo por WhatsApp o /aprobar y nadie abrió /resumen ni /historial.
import { syncHistory } from '@/lib/dashboard/sync';
import { currentDemoKey } from '@/lib/db/demo-state';
import { historyStore } from '@/lib/db/history-store';
import { historyReply } from './history-chat';
import { CHAT_VACIADO } from './clear-chat';
import { isBelotag, offerContact, pendingContactOffer, resetContactOffers, saveContactReply } from './contacts';
import { deleteReply } from './delete-chat';
import type { InvoiceDeps } from './invoice-chat';
import { approvalMailConfig, emailsApprovalCode, mailApprovalCode, maskEmail, resetApprovalMail } from './approval-mail';
import { invoiceReply } from './invoice-chat';
import { invoiceFileReply, type Attachment } from './invoice-file';
import { llmFromEnv } from './llm';
import { formatMoney, handleMessage, type RouterDeps } from './router';

export { formatMoney } from './router';
// Avisos proactivos: otros módulos llaman getNotifier().notify(userId, texto)
export { getNotifier } from './notifier';

/**
 * Reiniciar del panel (issue #16): vacía la conversación y también lo que el agente dejó esperando
 * respuesta, para que un "sí" después de reiniciar no guarde el contacto de una factura vieja.
 */
export function resetNotifier(): void {
  resetConversation();
  resetContactOffers();
  resetApprovalMail();
}
export { billNoticeText, explainProposal, explainResult, explainAnswer } from './explainer';

const MES_LARGO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// Las categorías viven en el estado de la demo (lib/dashboard/category-store); el gasto sale del resumen
const categoryDeps: CategoryChatDeps = {
  list: getCategories,
  add: addCategory,
  update: updateCategory,
  addKeywords,
  remove: removeCategory,
  async spending(userId) {
    const d = await getDashboard(userId);
    const current = d.months.at(-1);
    return {
      monthLabel: MES_LARGO[Number(current?.key.slice(5, 7) ?? 1) - 1],
      month: current?.byCategory ?? {},
      year: d.totals.byCategory,
    };
  },
};

function realDeps(): RouterDeps {
  return {
    async getBalances(userId) {
      const balances = await getBelo().getBalances(userId);
      return balances.map((b) => ({ amount: b.available, currency: b.currency }));
    },
    // Colchón de Francisco: vive en la regla de saldo ocioso aunque esté apagada (D15) y es el mínimo que no
    // quiere tocar; "¿me alcanza?" lo respeta. Sale de las reglas editables (H-71, P2): si Francisco lo cambió
    // en /reglas o con "deja siempre…", vale el nuevo. Sin regla, 0.
    async getCushion(userId) {
      const rule = getRules(userId).find((r) => r.type === 'idle_balance');
      return rule?.params.cushion ?? '0';
    },
    // "Deja siempre 300 mil" (H-71): lo guarda con la misma validación que /reglas
    async setCushion(userId, amount) {
      // Solo pesos enteros y solo dígitos: updateRules trata los puntos como separador de miles, así que
      // "300000.50" sin convertir se leería como 30.000.050
      if (!/^\d{1,12}(\.\d{1,2})?$/.test(amount.amount)) return 'No entendí el monto del colchón. Escríbelo así: deja siempre 300 mil.';
      const pesos = new Decimal(amount.amount);
      if (!pesos.isInteger()) return 'El colchón va en pesos enteros, sin centavos. Escríbelo así: deja siempre 300 mil.';
      const r = updateRules(userId, { cushion: pesos.toFixed(0) });
      if (!r.ok) return `No pude cambiar tu colchón: ${r.errors.join(' ')}`;
      if (r.changed.length === 0) return `Tu colchón ya es ${formatMoney(amount)}. No cambié nada.`;
      return (
        `Listo: tu colchón ahora es ${formatMoney(amount)}. No te propongo tocar esa plata y "¿me alcanza?" la respeta. ` +
        'Puedes verlo o cambiarlo en Tus reglas.'
      );
    },
    // Orquestador compartido (issue #7, P2)
    async answerProposal(userId, option) {
      const res = await getOrchestrator().answerProposal(userId, option);
      if (res.kind !== 'awaiting_approval') return explainAnswer(res);
      setReplyCard(approvalCard(res.proposal, res.operation));
      // Francisco de WhatsApp: el código de Belo le llega al correo en vez de verse en /aprobar
      const mailed = await mailOperationCode(res.operation.beloRef, res.proposal);
      return mailed ? `${explainAnswer(res)}
${mailed}` : explainAnswer(res);
    },
    async explainLatest(userId) {
      const p = getOrchestrator().latestProposal(userId);
      return p ? explainWhy(p) : undefined;
    },
    getSummary: summaryFor,
    async hasPendingProposal(userId) {
      return getOrchestrator().pendingProposal(userId) !== undefined;
    },
    // D15: "recuérdame pagar Netflix el 4"
    async addReminder(userId, r) {
      try {
        return reminderSavedText(getOrchestrator().addBill(userId, r));
      } catch (e) {
        return e instanceof Error ? `${e.message}.` : 'No pude guardar ese recordatorio.';
      }
    },
    // #21: lo ahorrado no pasa de lo que hay en Belo
    async getGoals(userId) {
      return getOrchestrator().getGoals(userId, await getBelo().getBalances(userId));
    },
    // #22: cuánto está apartado en sobres por moneda, para "saldo" y "¿me alcanza?"
    async getSetAside(userId) {
      return setAsideByCurrency(getOrchestrator().envelopes(userId), await getBelo().getBalances(userId));
    },
    // H-36 (#15): "mándale…" y "divide…". La propuesta va en la respuesta misma del chat, por eso no se
    // llama a announceProposal: si no, Francisco la recibiría dos veces por WhatsApp.
    async proposeTransfer(userId, cmd) {
      const res = await getOrchestrator().proposeTransfer(userId, cmd);
      // Un envío a un belotag que no está en contactos: queda la oferta de "guardar contacto" y luego se propone
      if (res.kind === 'contact_none' && cmd.type === 'send' && isBelotag(cmd.contact)) {
        offerContact(userId, { name: cmd.contact.toLowerCase(), belotag: cmd.contact.toLowerCase(), amount: cmd.amount });
      }
      if (res.kind === 'proposed') setReplyCard(proposalCard(res.proposal, undefined, supersededLines(res.superseded)));
      return res;
    },
    // D24: categorías del resumen por el chat
    categories: (userId, text) => categoryReply(userId, text, categoryDeps),
    // "reglas": lo que el agente propone hoy con los números de Francisco (la misma lógica de /reglas)
    async getRulesSummary(userId) {
      const fx = await getBelo()
        .getFxRate(userId)
        .catch(() => null);
      const orchestrator = getOrchestrator();
      return describeRules({
        rules: franciscoRules(userId),
        bills: [...franciscoBills(userId), ...orchestrator.customBills(userId)],
        fx,
      }).propone;
    },
    card: setReplyCard,
    // Cerebro v2: dólar, ahorrar más, metas, cambiar, gastos, pagos y reglas (lib/agent/tools.ts)
    tool: (userId: string, cmd: ToolCommand) => runTool(userId, cmd, toolDeps()),
    // Cuentas de cobro pegadas (issue #20): reglas fijas, con IA solo si las reglas no alcanzan
    analyzeInvoice: (text: string) => analyzeInvoice(text, { llm }),
    ...contactDeps(),
    contactOffer: pendingContactOffer,
    // Borrar lo que Francisco creó (metas, recordatorios y contactos); lo de la demo queda protegido
    async deleteItem(userId, req) {
      return deleteReply(userId, req, {
        removeGoal: (u, name) => getOrchestrator().removeGoal(u, name),
        removeBill: (u, name) => getOrchestrator().removeBill(u, name),
        removeContact: (u, name) => getBeloMock().removeContact(u, name),
      });
    },
    async clearChat(userId) {
      getNotifier().clear(userId);
      return CHAT_VACIADO;
    },
    async historyInfo(userId, q) {
      // Lee la tabla de movimientos ya al día (lo mismo que /historial y /resumen), con los nombres de los contactos
      const [rows, contacts] = await Promise.all([syncHistory(currentDemoKey(), historyStore()), getBelo().listContacts(userId).catch(() => [])]);
      const names = new Map(contacts.map((c) => [c.belotag.toLowerCase(), c.name]));
      return historyReply(q, rows, nowIso(), names);
    },
    async contactsInfo(userId, q) {
      const belo = getBelo();
      const [contacts, txs] = await Promise.all([belo.listContacts(userId), belo.listTransactions(userId)]);
      return contactsReply(q, contacts, txs);
    },
    async saveContact(userId, req) {
      return saveContactReply(userId, req, {
        addContact: (u, c) => getBeloMock().addContact(u, c),
        proposeTransfer: this.proposeTransfer,
      });
    },
    ...(llm
      ? {
          interpret: (text: string) => interpret(text, llm),
          // D15 fase 5: conversación con el contexto de su plata y los últimos mensajes (memoria corta)
          converse: async (userId: string, text: string, channel?: InboundMessage['channel']) => {
            const all = getNotifier().list(userId);
            // El mensaje actual ya quedó guardado (lib/channels/inbound): no se repite en la historia
            const history = (all.at(-1)?.from === 'francisco' && all.at(-1)?.text === text ? all.slice(0, -1) : all).map(
              (m) => ({ from: m.from, text: m.text }),
            );
            return converse(text, {
              llm,
              context: await moneyContext(userId),
              history,
              timeoutMs: channel === 'whatsapp' ? WHATSAPP_CONVERSATION_TIMEOUT_MS : CONVERSATION_TIMEOUT_MS,
            });
          },
        }
      : {}),
  };
}

/** Las herramientas del cerebro v2 conectadas a Belo, el orquestador y las reglas editables. */
function toolDeps(): ToolDeps {
  const belo = getBelo();
  const orch = getOrchestrator();
  return {
    balances: (u) => belo.getBalances(u),
    fx: (u) => belo.getFxRate(u),
    transactions: (u) => belo.listTransactions(u),
    envelopes: (u) => orch.envelopes(u),
    bills: (u) => [...franciscoBills(u), ...orch.customBills(u)],
    ruleValue: (u, field) => currentValues(u)[field],
    updateRule(u, field, value) {
      // Pesos enteros (colchón, pesos del mes): updateRules lee los puntos como separador de miles
      let v = value;
      if (EDITABLE[field].kind === 'money') {
        v = v.replace(/\.0+$/, '');
        if (v.includes('.')) return { ok: false, errors: ['Ese valor va en pesos enteros, sin centavos.'] };
      }
      const r = updateRules(u, { [field]: v });
      return r.ok ? { ok: true, changed: r.changed.length > 0 } : r;
    },
    addGoal: (u, name, target) => orch.addGoal(u, name, target),
    findGoal: (u, q) => orch.findGoal(u, q),
    proposeConvert: (u, amount, to) => orch.proposeConvert(u, amount, to),
    proposeGoalDeposit: (u, goal, amount) => orch.proposeGoalDeposit(u, goal, amount),
    proposalText(p, notice) {
      setReplyCard(proposalCard(p, undefined, notice));
      return explainProposal(p).short;
    },
    now: nowIso,
    agentOpPrefix: AGENT_OP_PREFIX,
  };
}

/** Manda por correo el código de una operación nueva o reenviada. Devuelve la línea para el chat, o null. */
export async function mailOperationCode(
  ref: string,
  p: Pick<Proposal, 'amount' | 'to'>,
  opts: { resent?: boolean; code?: string } = {},
): Promise<string | null> {
  if (!emailsApprovalCode()) return null;
  const code = opts.code ?? getBeloMock().getApprovalCode(ref);
  if (!code) return null;
  const what = `${formatMoney(p.amount)}${p.to?.belotag ? ` a ${p.to.belotag}` : ''}`;
  const sent = await mailApprovalCode({ ref, code, what, resent: opts.resent });
  const to = approvalMailConfig()?.to;
  return sent === 'sent' && to ? `Te mandé el código de aprobación a ${maskEmail(to)}.` : null;
}

/** Resumen de la quincena con la bitácora del orquestador y los movimientos de Belo (D15). */
export async function summaryFor(userId: string): Promise<string> {
  const belo = getBelo();
  const orch = getOrchestrator();
  const [txs, balances] = await Promise.all([belo.listTransactions(userId), belo.getBalances(userId)]);
  const names = new Map(orch.envelopes(userId).map((e) => [e.id, e.name]));
  const s = buildSummary({ now: nowIso(), log: orch.listLog(userId), txs, balances, agentOpPrefix: AGENT_OP_PREFIX });
  return summaryText(s, (id) => names.get(id) ?? 'tu sobre');
}

function rulesLine(userId: string): string {
  const v = currentValues(userId);
  const cop = (a?: string) => (a ? formatMoney({ amount: a, currency: 'COLt' }) : '?');
  return [
    `de cada pago en dólares aparta ${v.taxPercent ?? '?'}% para impuestos y ${v.savePercent ?? '?'}% para ahorro`,
    `cambia ${cop(v.monthlyPesos)} a pesos para el mes`,
    `colchón ${cop(v.cushion)}`,
    `avisa del dólar cuando pasa ${v.minAboveAvgPercent ?? '?'}% sobre el promedio`,
    `topes ${cop(v.dailyCap)} al día y ${cop(v.monthlyCap)} al mes`,
  ].join('; ');
}

// Resumen de la plata de Francisco para la IA. Solo lectura. Las cifras van para que la IA entienda el
// contexto; en su respuesta no las puede repetir (barandal de conversation.ts).
async function moneyContext(userId: string): Promise<string> {
  try {
    const belo = getBelo();
    const orch = getOrchestrator();
    const [balances, fx] = await Promise.all([belo.getBalances(userId), belo.getFxRate(userId)]);
    const saldo = balances.map((b) => formatMoney({ amount: b.available, currency: b.currency })).join(' y ');
    const sobres = orch
      .envelopes(userId)
      .map((e) => `${e.name} ${formatMoney({ amount: e.balance, currency: e.currency })}`)
      .join(', ');
    const pending = orch.pendingProposal(userId);
    const hoy = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(nowIso()));
    const recordatorios = [...franciscoSeed().bills, ...orch.customBills(userId)].map((b) => `${b.name} (día ${b.dueDay})`).join(', ');
    return [
      `Hoy es ${hoy}.`,
      `Saldo: ${saldo}.`,
      `Recordatorios de pago: ${recordatorios || 'ninguno'}.`,
      `Sobres y metas: ${sobres || 'ninguno'}.`,
      `Sus reglas: ${rulesLine(userId)}.`,
      `Dólar: ${formatMoney({ amount: fx.copPerUsdt, currency: 'COLt' })} (promedio del mes ${formatMoney({ amount: fx.avg30d, currency: 'COLt' })}).`,
      pending
        ? `Tiene una propuesta esperando respuesta: ${explainProposal(pending).short.split('\n')[0]}`
        : 'No tiene propuestas esperando respuesta.',
    ].join('\n');
  } catch {
    return 'No se pudo leer su saldo en este momento.';
  }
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

/**
 * Responde una foto de factura (chat web). La lee la IA (si está activa) y sigue el mismo camino que una
 * factura pegada: guardianes, propuesta solo si todo coincide y aprobación en Belo. Nunca paga sola.
 */
export function replyToInvoicePhoto(userId: string, photo: Photo): Promise<string> {
  const deps = realDeps();
  return invoicePhotoReply(userId, photo, {
    analyzeInvoice: (text: string) => analyzeInvoice(text, { llm }),
    proposeTransfer: deps.proposeTransfer,
    card: setReplyCard,
    ...contactDeps(),
    ...(llm ? { readPhoto: (p: Photo) => analyzeInvoicePhoto(p, { userId, llm }) } : {}),
  });
}

/** Contactos de Belo para las facturas: si el belotag ya está y, si no, la oferta de "guardar contacto". */
function contactDeps(): Required<Pick<InvoiceDeps, 'isContact' | 'offerContact'>> {
  return {
    async isContact(userId, belotag) {
      const contacts = await getBelo().listContacts(userId);
      return contacts.some((c) => c.belotag.toLowerCase() === belotag.toLowerCase());
    },
    offerContact,
  };
}

/** Responde un mensaje ya normalizado. `msg.from` debe ser el id de usuario (p. ej. FRANCISCO_ID). */
export function replyTo(msg: InboundMessage): Promise<string> {
  return handleMessage(msg, realDeps());
}

/**
 * Responde una factura en archivo (PDF o foto) que llegó por WhatsApp, correo o el chat web: la IA la
 * transcribe y pasa por los mismos guardianes que una factura pegada. Nunca lanza.
 */
export function replyToInvoiceFile(userId: string, file: Attachment): Promise<string> {
  return invoiceFileReply(userId, file, {
    llm,
    analyzeInvoice: (text: string) => analyzeInvoice(text, { llm }),
    proposeTransfer: realDeps().proposeTransfer,
    ...contactDeps(),
  });
}

/** Una cuenta de cobro en texto que no llegó por el chat (por ejemplo, en el cuerpo de un correo). */
export function replyToInvoiceText(userId: string, text: string): Promise<string> {
  return invoiceReply(userId, text, {
    analyzeInvoice: (t: string) => analyzeInvoice(t, { llm }),
    proposeTransfer: realDeps().proposeTransfer,
    ...contactDeps(),
  });
}
