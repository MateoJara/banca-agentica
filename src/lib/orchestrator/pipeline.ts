// Issue #9: del vigía a Francisco. Recibe los eventos del vigía, evalúa las reglas activas con el motor,
// crea las propuestas en el orquestador (sin duplicar) y las anuncia por el agente (P3).
// También corre tick() (H-22) y avisa lo que está por vencer o venció.
// No va en index.ts para no crear un ciclo: agent → orchestrator/index, y pipeline → agent.
import type { Proposal, Rule, WatchEvent } from '@/contratos';
import { getBelo, type BeloClient, type Tx } from '@/lib/belo';
import { announceProposal, billNoticeText, explainResult, formatMoney, getNotifier, summaryFor } from '@/lib/agent';
import type { ChatCard } from '@/lib/agent/cards';
import { reminderCard } from '@/lib/agent/card-builders';
import { evaluateIdleBalance, type ProposalDraft } from '@/lib/engine/idle-balance';
import Decimal from 'decimal.js';
import { dueNotices, evaluateBillReminders, type Bill } from '@/lib/engine/bills';
import { evaluateFxAlert } from '@/lib/engine/fx-alert';
import { evaluateIncomeSplit } from '@/lib/engine/income-split';
import { isSummaryDay, periodOf } from '@/lib/engine/summary';
import { evaluatePayday } from '@/lib/engine/payday';
import { evaluateRoundUpBatch, type Expense } from '@/lib/engine/round-up';
import { nowIso } from '@/lib/watcher/clock';
import { getOrchestrator, franciscoBills, franciscoRules } from './index';
import type { Orchestrator } from './orchestrator';

export type PipelineDeps = {
  orchestrator: Orchestrator;
  belo: BeloClient;
  rules: (userId: string) => Rule[];
  now: () => string;
  announce: (p: Proposal) => Promise<unknown>;
  notify: (userId: string, text: string, card?: ChatCard) => Promise<unknown>;
  bills?: (userId: string) => Bill[]; // pagos fijos (D15); sin ellos no hay recordatorios
  summary?: (userId: string) => Promise<string>; // resumen de la quincena (D15)
};

export type PipelineResult = {
  created: Proposal[];
  reminded: Proposal[];
  expired: Proposal[];
  errors: string[]; // un evento o aviso que falló no detiene a los demás
};

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Dólares ya comprometidos en operaciones que esperan la aprobación o están en camino: lo que se cambia
 * y lo que va a los sobres (reparto del pago). Siguen en el saldo hasta que Belo confirma, pero no están
 * libres. Sin esto, con el reparto sin aprobar, la alerta del dólar contaba los USD 1.800 como libres.
 */
export function usdtInFlight(log: readonly { proposal: Proposal; operation?: { status: string } }[]): Decimal {
  let total = new Decimal(0);
  for (const { proposal, operation } of log) {
    if (!operation || (operation.status !== 'awaiting_approval' && operation.status !== 'pending')) continue;
    if (proposal.amount.currency === 'USDT') total = total.plus(proposal.amount.amount);
    for (const e of proposal.envelopes ?? []) if (e.amount.currency === 'USDT') total = total.plus(e.amount.amount);
  }
  return total;
}

// Gastos del día para el redondeo: salidas ya hechas. Las conversiones del propio agente (swap)
// no cuentan, para no redondear lo que ya se apartó.
function expensesFrom(txs: readonly Tx[]): Expense[] {
  return txs
    .filter((t) => t.direction === 'out' && t.status === 'success' && t.type !== 'swap')
    .map((t) => ({ id: t.id, amount: t.amount, at: t.at }));
}

function reminderText(p: Proposal, minutesLeft: number): string {
  return (
    `Te quedan ${minutesLeft} min para responder la propuesta de ${formatMoney(p.amount)}. ` +
    'Dime *sí, adelante* para hacerlo o *no, gracias* para dejarlo así.'
  );
}

export async function processWatchEvents(
  userId: string,
  events: readonly WatchEvent[],
  deps: PipelineDeps,
): Promise<PipelineResult> {
  const { orchestrator, belo } = deps;
  const result: PipelineResult = { created: [], reminded: [], expired: [], errors: [] };
  const now = deps.now();
  const rules = deps.rules(userId).filter((r) => r.active);
  const ruleOf = (type: Rule['type']) => rules.find((r) => r.type === type);

  if (events.length > 0) {
    const [balances, txs] = await Promise.all([belo.getBalances(userId), belo.listTransactions(userId)]);
    const colt = balances.find((b) => b.currency === 'COLt');
    const balance = { amount: colt?.available ?? '0.00', currency: 'COLt' as const };

    // Saldo ocioso y redondeo son sugerencias: nunca le quitan el lugar a otra propuesta que espera respuesta
    // ni a un pago fijo que hay que recordar hoy (solo puede haber una propuesta viva, D15).
    const billRuleForPriority = ruleOf('bill_reminder');
    const lowPriorityBlocked = () =>
      !!orchestrator.pendingProposal(userId) ||
      (!!billRuleForPriority &&
        !!deps.bills &&
        evaluateBillReminders({
          userId,
          rule: billRuleForPriority,
          bills: deps.bills(userId),
          balance,
          now,
          existingIdemKeys: orchestrator.existingIdemKeys(userId),
        }) !== null);

    for (const event of events) {
      let proposal: Proposal | null = null;
      try {
        // Se recalcula en cada vuelta: una propuesta creada en esta misma pasada también cuenta
        const existingIdemKeys = orchestrator.existingIdemKeys(userId);
        let draft: ProposalDraft | null = null;
        const idle = ruleOf('idle_balance');
        const roundUp = ruleOf('round_up');
        const payday = ruleOf('payday');
        const incomeSplit = ruleOf('income_split');

        const fxAlert = ruleOf('fx_alert');
        if (event.kind === 'fx_rate' && fxAlert && !orchestrator.pendingProposal(userId)) {
          // D15: dólar alto → cambiar parte de los dólares libres. Los sobres en USDT no se tocan.
          const usdt = balances.find((b) => b.currency === 'USDT');
          const reserved = orchestrator
            .envelopes(userId)
            .filter((e) => e.currency === 'USDT')
            .reduce((sum, e) => sum.plus(e.balance), new Decimal(0))
            .plus(usdtInFlight(orchestrator.listLog(userId)));
          draft = evaluateFxAlert({
            userId,
            rule: fxAlert,
            event,
            usdtBalance: { amount: usdt?.available ?? '0.00', currency: 'USDT' },
            reservedUsdt: reserved.toFixed(2),
            now,
            existingIdemKeys,
          });
        } else if (event.kind === 'idle_balance' && idle && !lowPriorityBlocked()) {
          draft = evaluateIdleBalance({ userId, event, rule: idle, now, existingIdemKeys });
        } else if (event.kind === 'round_up_batch' && roundUp && !lowPriorityBlocked()) {
          draft = evaluateRoundUpBatch({ userId, rule: roundUp, expenses: expensesFrom(txs), balance, now, existingIdemKeys });
        } else if (event.kind === 'income_detected' && event.amount.currency === 'USDT' && incomeSplit) {
          // D15: el pago en dólares se reparte en sobres y lo del mes pasa a pesos a la tasa de hoy
          const usdt = balances.find((b) => b.currency === 'USDT');
          const fx = await belo.getFxRate(userId);
          draft = evaluateIncomeSplit({
            userId,
            rule: incomeSplit,
            event,
            usdtBalance: { amount: usdt?.available ?? '0.00', currency: 'USDT' },
            copPerUsdt: fx.copPerUsdt,
            existingIdemKeys,
          });
          // El reparto del pago no se pierde: si había otra propuesta esperando, se deja vencida y se avisa
          if (draft) {
            for (const old of orchestrator.supersedePending(userId)) {
              result.expired.push(old);
              await deps
                .notify(userId, `Dejé de lado la propuesta de ${formatMoney(old.amount)} para que veas primero tu pago. No se movió nada.`)
                .catch((e) => result.errors.push(`aviso: ${messageOf(e)}`));
            }
          }
        } else if (event.kind === 'income_detected' && payday) {
          draft = evaluatePayday({ userId, rule: payday, event, balance, existingIdemKeys });
        }
        // expense_detected no crea propuesta: el gasto se junta en el lote diario (H-11)

        proposal = draft && orchestrator.createProposal(draft);
      } catch (e) {
        // Una regla mal escrita no debe frenar las demás ni los vencimientos
        result.errors.push(`${event.kind}: ${messageOf(e)}`);
        continue;
      }
      if (proposal) {
        result.created.push(proposal);
        await deps.announce(proposal).catch((e) => result.errors.push(`anuncio ${proposal!.id}: ${messageOf(e)}`));
      }
    }
  }

  // D15: el 15 y el último día del mes, el resumen de la quincena sale solo, una vez
  if (deps.summary && isSummaryDay(now) && orchestrator.markOnce(`summary:${userId}:${periodOf(now).key}`)) {
    try {
      await deps.notify(userId, await deps.summary(userId));
    } catch (e) {
      result.errors.push(`resumen: ${messageOf(e)}`);
    }
  }

  // D15: recordatorio de pago. Corre siempre (no necesita un evento) pero solo si Francisco no tiene otra
  // propuesta esperando respuesta: así un "sí, adelante" nunca queda ambiguo y no se le amontonan mensajes.
  const billRule = ruleOf('bill_reminder');
  if (billRule && deps.bills && !orchestrator.pendingProposal(userId)) {
    let proposal: Proposal | null = null;
    try {
      const balances = await belo.getBalances(userId);
      const colt = balances.find((b) => b.currency === 'COLt');
      const draft = evaluateBillReminders({
        userId,
        rule: billRule,
        bills: deps.bills(userId),
        balance: { amount: colt?.available ?? '0.00', currency: 'COLt' },
        now,
        existingIdemKeys: orchestrator.existingIdemKeys(userId),
      });
      proposal = draft && orchestrator.createProposal(draft);
    } catch (e) {
      result.errors.push(`recordatorio: ${messageOf(e)}`);
    }
    if (proposal) {
      result.created.push(proposal);
      await deps.announce(proposal).catch((e) => result.errors.push(`anuncio ${proposal!.id}: ${messageOf(e)}`));
    }
  }

  // D15: pagos que solo se avisan (Netflix, en dólares o sin belotag), una vez por vencimiento
  if (billRule && deps.bills) {
    try {
      const { daysBefore } = billRule.params;
      const notices = dueNotices(deps.bills(userId), now, Number(daysBefore ?? '1'));
      for (const { bill, dueDate, days } of notices) {
        if (!orchestrator.markOnce(`bill-notice:${userId}:${bill.id}:${dueDate}`)) continue;
        const fx = bill.currency === 'USDT' ? await belo.getFxRate(userId) : undefined;
        await deps.notify(userId, billNoticeText(bill, dueDate, days, fx));
      }
    } catch (e) {
      result.errors.push(`aviso de pago: ${messageOf(e)}`);
    }
  }

  // H-22: avisos y vencimientos, cada vez que corre el vigía
  const due = orchestrator.tick(userId);
  for (const { proposal, minutesLeft } of due.reminders) {
    result.reminded.push(proposal);
    await deps.notify(userId, reminderText(proposal, minutesLeft), reminderCard(proposal, minutesLeft)).catch((e) => result.errors.push(`aviso: ${messageOf(e)}`));
  }
  for (const proposal of due.expired) {
    result.expired.push(proposal);
    await deps
      .notify(userId, explainResult({ status: 'expired' }, proposal))
      .catch((e) => result.errors.push(`vencida: ${messageOf(e)}`));
  }
  return result;
}

// Versión con todo lo real (orquestador compartido, Belo, seed de Francisco, agente de P3).
// La llaman el panel después de adelantar el reloj o simular un movimiento, y el canal al entrar un mensaje.
export function runPipeline(userId: string, events: readonly WatchEvent[]): Promise<PipelineResult> {
  return processWatchEvents(userId, events, {
    orchestrator: getOrchestrator(),
    belo: getBelo(),
    rules: franciscoRules,
    now: nowIso,
    announce: announceProposal,
    notify: (uid, text, card) => getNotifier().notify(uid, text, card),
    bills: (uid) => [...franciscoBills(uid), ...getOrchestrator().customBills(uid)],
    summary: summaryFor,
  });
}
