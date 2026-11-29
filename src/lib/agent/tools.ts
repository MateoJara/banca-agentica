// Cerebro v2 (D15): las herramientas que el agente usa para responder cosas útiles más allá de los
// comandos fijos. Cada herramienta lee datos reales (Belo, orquestador, reglas) y arma el texto con las
// cifras que calcula el motor; la IA solo elige cuál usar y acompaña con una frase sin cifras.
// Lo que mueve plata sale como propuesta: Francisco dice "sí, adelante" y aprueba en Belo, como siempre.
import Decimal from 'decimal.js';
import type { Currency, Money, Proposal } from '@/contratos';
import type { Balance, FxRate, Tx } from '@/lib/belo/types';
import { dueDateText, nextDueDate, daysUntil, type Bill } from '@/lib/engine/bills';
import type { Envelope } from '@/lib/engine/goals';
import { monthsToGoal } from '@/lib/engine/manual';
import { periodOf } from '@/lib/engine/summary';
import { bogotaDay } from '@/lib/engine/bogota';
import { supersededLines } from './explainer';
import { formatMoney } from './router';

export type ToolCommand =
  | { type: 'fx' }
  | { type: 'save_more' }
  | { type: 'edit_rule'; field: EditableRuleField; value: string }
  | { type: 'create_goal'; name: string; target: Money }
  | { type: 'save_to_goal'; goal: string; amount: Money }
  | { type: 'convert'; amount: Money; to: Currency }
  | { type: 'spending' }
  | { type: 'reminders' }
  | { type: 'rules' }; // lo resuelve el router con describeRules (H-70)

// Los campos de las reglas que el chat puede cambiar (los mismos de /reglas, H-71)
export const CHAT_EDITABLE = [
  'savePercent',
  'taxPercent',
  'monthlyPesos',
  'cushion',
  'minAboveAvgPercent',
  'convertPercent',
  // Saldo ocioso y redondeo (D31)
  'idleHours',
  'idlePercent',
  'roundMultiple',
  'roundBatchAt',
] as const;
export type EditableRuleField = (typeof CHAT_EDITABLE)[number];

const FIELD_TEXT: Record<EditableRuleField, (v: string) => string> = {
  savePercent: (v) => `apartas el ${v}% de cada pago en dólares para ahorro`,
  taxPercent: (v) => `apartas el ${v}% de cada pago en dólares para impuestos`,
  monthlyPesos: (v) => `cada pago te cambio ${formatMoney({ amount: v, currency: 'COLt' })} a pesos para el mes`,
  cushion: (v) => `tu colchón es ${formatMoney({ amount: v, currency: 'COLt' })}`,
  minAboveAvgPercent: (v) => `te aviso cuando el dólar pase ${v}% sobre el promedio del mes`,
  convertPercent: (v) => `en la alerta del dólar te propongo cambiar el ${v}% de lo libre`,
  idleHours: (v) => `si tus pesos llevan ${v} horas quietos te propongo pasar una parte a dólares`,
  idlePercent: (v) => `del saldo quieto te propongo ahorrar el ${v}% de lo que pasa del colchón`,
  roundMultiple: (v) => `redondeo tus gastos a ${formatMoney({ amount: v, currency: 'COLt' })} y aparto la diferencia`,
  roundBatchAt: (v) => `el redondeo del día te lo propongo a las ${v}`,
};

export type ManualResultLike =
  | { kind: 'proposed'; proposal: Proposal; superseded?: Proposal[] }
  | { kind: 'insufficient'; free?: Money }
  | { kind: 'wait_split' }
  | { kind: 'duplicate' }
  | { kind: 'capped'; room: string }
  | { kind: 'invalid'; reason: string };

/** Lo que necesitan las herramientas. Se inyecta para poder probarlas sin red. */
export type ToolDeps = {
  balances(userId: string): Promise<Balance[]>;
  fx(userId: string): Promise<FxRate>;
  transactions(userId: string): Promise<Tx[]>;
  envelopes(userId: string): Envelope[];
  bills(userId: string): Bill[];
  ruleValue(userId: string, field: EditableRuleField): string | undefined;
  updateRule(userId: string, field: EditableRuleField, value: string): { ok: true; changed: boolean } | { ok: false; errors: string[] };
  addGoal(userId: string, name: string, target: Money): { ok: true; goal: Envelope } | { ok: false; reason: string };
  findGoal(userId: string, query: string): Envelope[];
  proposeConvert(userId: string, amount: Money, to: Currency): Promise<ManualResultLike>;
  proposeGoalDeposit(userId: string, goal: Envelope, amount: Money): Promise<ManualResultLike>;
  proposalText(p: Proposal, notice?: string[]): string; // el mensaje de la propuesta (explicador), y la tarjeta si hay chat web
  now(): string;
  agentOpPrefix: string;
};

const cop = (amount: string | Decimal) =>
  formatMoney({ amount: typeof amount === 'string' ? amount : amount.toFixed(2), currency: 'COLt' });
const usd = (amount: string | Decimal) =>
  `USD ${formatMoney({ amount: typeof amount === 'string' ? amount : amount.toFixed(2), currency: 'USDT' })
    .replace(' USDT', '')
    .replace(/,00$/, '')}`;
const money = (m: Money) => (m.currency === 'COLt' ? cop(m.amount) : usd(m.amount));

/** Dólares libres: el saldo en USDT menos lo marcado en sobres en dólares (impuestos, ahorro). */
function freeUsdt(balances: Balance[], envelopes: Envelope[]): Decimal {
  const total = new Decimal(balances.find((b) => b.currency === 'USDT')?.available ?? '0');
  const marked = envelopes.filter((e) => e.currency === 'USDT').reduce((s, e) => s.plus(e.balance), new Decimal(0));
  return Decimal.max(0, total.minus(marked));
}

/** El último pago en dólares que entró (para estimar metas), o USD 1.800 si todavía no hay ninguno. */
function lastIncomeUsdt(txs: Tx[], prefix: string): string {
  const last = [...txs]
    .filter((t) => t.direction === 'in' && t.amount.currency === 'USDT' && t.status === 'success' && !t.id.startsWith(prefix))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
  return last?.amount.amount ?? '1800.00';
}

function manualText(r: ManualResultLike, deps: ToolDeps, what: string): string {
  switch (r.kind) {
    case 'proposed': {
      const before = supersededLines(r.superseded);
      return [...before, deps.proposalText(r.proposal, before)].join('\n');
    }
    case 'insufficient':
      return r.free
        ? `No te alcanza para ${what}: libres tienes ${money(r.free)} (no cuento lo que está en tus sobres ni tu colchón). No te propongo nada.`
        : `No te alcanza para ${what}, así que no te propongo nada. Escribe *saldo* para ver cuánto tienes.`;
    case 'wait_split':
      return 'Antes responde la propuesta de tu pago: *sí, adelante*, *después* o *no, gracias*.';
    case 'duplicate':
      return 'Ese mismo pedido ya lo hiciste hace un momento. Si te sirve, dime *sí, adelante* sobre la propuesta que te mandé.';
    case 'capped':
      return `Eso pasaría tus topes. Hoy te quedan ${cop(r.room)} disponibles; puedes subirlos en *Reglas* de la web.`;
    case 'invalid':
      return `${r.reason}.`;
  }
}

export async function runTool(userId: string, cmd: ToolCommand, deps: ToolDeps): Promise<string> {
  switch (cmd.type) {
    case 'fx': {
      const [fx, balances] = await Promise.all([deps.fx(userId), deps.balances(userId)]);
      const rate = new Decimal(fx.copPerUsdt);
      const avg = new Decimal(fx.avg30d);
      const diff = rate.minus(avg).div(avg).times(100).toDecimalPlaces(1, Decimal.ROUND_DOWN);
      const free = freeUsdt(balances, deps.envelopes(userId));
      const threshold = deps.ruleValue(userId, 'minAboveAvgPercent') ?? '3';
      const where = diff.gt(0)
        ? `${diff.toFixed().replace('.', ',')}% por encima del promedio del mes (${cop(fx.avg30d)})`
        : diff.lt(0)
          ? `${diff.abs().toFixed().replace('.', ',')}% por debajo del promedio del mes (${cop(fx.avg30d)})`
          : `igual al promedio del mes (${cop(fx.avg30d)})`;
      const lines = [`El dólar está hoy a ${cop(fx.copPerUsdt)}, ${where}.`];
      if (free.gt(0)) {
        lines.push(`Tienes ${usd(free)} libres (sin contar impuestos ni ahorro): hoy serían ${cop(free.times(rate).floor())}.`);
      }
      lines.push(
        diff.gte(threshold)
          ? 'Está alto. Si quieres cambiar una parte, dime por ejemplo *cambia 100 dólares a pesos*.'
          : `Te aviso solo cuando pase ${threshold}% sobre el promedio; así no te lleno de mensajes.`,
      );
      return lines.join('\n');
    }

    case 'save_more': {
      const save = deps.ruleValue(userId, 'savePercent') ?? '20';
      const txs = await deps.transactions(userId);
      const income = lastIncomeUsdt(txs, deps.agentOpPrefix);
      const now = new Decimal(income).times(save).div(100).toDecimalPlaces(2, Decimal.ROUND_DOWN);
      if (Number(save) >= 55) {
        return [
          `Ya apartas el ${save}% de cada pago para ahorro (${usd(now)} de un pago de ${usd(income)}): es bastante.`,
          'Si quieres darle nombre a ese ahorro, dime por ejemplo *quiero ahorrar para un viaje de 2 millones*.',
        ].join('\n');
      }
      const next = Math.floor(Number(save)) + 5; // propuesta de subir 5 puntos enteros (porcentaje, no plata)
      const nextUsd = new Decimal(income).times(next).div(100).toDecimalPlaces(2, Decimal.ROUND_DOWN);
      return [
        `Hoy apartas el ${save}% de cada pago para ahorro: de un pago de ${usd(income)} son ${usd(now)}, y se quedan en dólares.`,
        `Si lo subes a ${next}%, serían ${usd(nextUsd)} por pago (${usd(nextUsd.minus(now))} más).`,
        `Dime *sube el ahorro a ${next}%* y lo cambio, o ponle nombre a lo que quieres: *quiero ahorrar para un viaje de 2 millones*.`,
      ].join('\n');
    }

    case 'edit_rule': {
      const r = deps.updateRule(userId, cmd.field, cmd.value);
      if (!r.ok) return `No pude cambiar eso: ${r.errors.join(' ')}`;
      const text = FIELD_TEXT[cmd.field](deps.ruleValue(userId, cmd.field) ?? cmd.value);
      if (!r.changed) return `Ya estaba así: ${text}. No cambié nada.`;
      return `Listo: desde ahora ${text}. Lo ves y lo cambias cuando quieras en *Reglas* de la web.`;
    }

    case 'create_goal': {
      const r = deps.addGoal(userId, cmd.name, cmd.target);
      if (!r.ok) {
        // Si la meta ya existe, se cuenta cómo va y cómo abonarle en vez de dejar la conversación sin salida
        // (pasaba con el botón "Quiero ahorrar para un viaje de 2 millones", porque Francisco ya tiene la meta Viaje)
        const same = deps.findGoal(userId, cmd.name).find((e) => e.kind === 'goal' && e.target);
        if (same) {
          const saved = money({ amount: same.balance, currency: same.currency });
          const target = money({ amount: same.target!, currency: same.currency });
          const pct = Math.min(100, Math.floor(new Decimal(same.balance).div(same.target!).times(100).toNumber()));
          return [
            `Ya tienes la meta *${same.name}*: llevas ${saved} de ${target} (${pct}%).`,
            `Para abonarle dime por ejemplo *aparta 200 mil para ${same.name.toLowerCase()}*, o crea otra con otro nombre: *quiero ahorrar para un computador de 3 millones*.`,
          ].join('\n');
        }
        return `${r.reason}.`;
      }
      const g = r.goal;
      const lines = [`Listo, creé tu meta *${g.name}*: ${money({ amount: g.target!, currency: g.currency })}.`];
      if (g.currency === 'COLt') {
        const [fx, txs] = await Promise.all([deps.fx(userId), deps.transactions(userId)]);
        const income = lastIncomeUsdt(txs, deps.agentOpPrefix);
        const monthlyPesos = new Decimal(income).times(fx.copPerUsdt).floor().toFixed(2);
        const plan = monthsToGoal(g.target!, monthlyPesos, '10');
        if (plan) {
          lines.push(
            `Si le apartas el 10% de tu pago (unos ${cop(plan.perMonth)} al mes), la logras en ${plan.months} ${plan.months === 1 ? 'mes' : 'meses'}.`,
          );
        }
      }
      lines.push(`Para abonarle ahora dime por ejemplo *aparta 200 mil para ${g.name.toLowerCase()}*.`);
      return lines.join('\n');
    }

    case 'save_to_goal': {
      const found = deps.findGoal(userId, cmd.goal);
      if (found.length === 0) {
        const names = deps
          .envelopes(userId)
          .filter((e) => e.kind === 'goal')
          .map((e) => e.name);
        return names.length
          ? `No encontré la meta «${cmd.goal}». Tus metas son: ${names.join(', ')}.`
          : `Todavía no tienes metas. Crea una así: *quiero ahorrar para ${cmd.goal} de 2 millones*.`;
      }
      if (found.length > 1) return `¿Para cuál? ${found.map((g) => g.name).join(' o ')}.`;
      const goal = found[0];
      if (goal.currency !== cmd.amount.currency) {
        return `Tu meta ${goal.name} va en ${goal.currency === 'COLt' ? 'pesos' : 'dólares'}. Escríbeme el monto en esa moneda.`;
      }
      return manualText(await deps.proposeGoalDeposit(userId, goal, cmd.amount), deps, `apartar ${money(cmd.amount)}`);
    }

    case 'convert':
      return manualText(
        await deps.proposeConvert(userId, cmd.amount, cmd.to),
        deps,
        `cambiar ${money(cmd.amount)}`,
      );

    case 'spending': {
      const txs = await deps.transactions(userId);
      const period = periodOf(deps.now());
      const spent = txs
        .filter(
          (t) =>
            t.direction === 'out' &&
            t.status === 'success' &&
            t.type !== 'swap' &&
            !t.id.startsWith(deps.agentOpPrefix) &&
            bogotaDay(t.at) >= period.from &&
            bogotaDay(t.at) <= period.to,
        )
        .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
      // D32: lo que el agente pagó o envió con tu aprobación también es gasto; va aparte para no confundirlo
      const byAgent = txs.filter(
        (t) =>
          t.direction === 'out' &&
          t.status === 'success' &&
          t.type !== 'swap' &&
          t.id.startsWith(deps.agentOpPrefix) &&
          bogotaDay(t.at) >= period.from &&
          bogotaDay(t.at) <= period.to,
      );
      const agentPesos = byAgent.filter((t) => t.amount.currency === 'COLt').reduce((s, t) => s.plus(t.amount.amount), new Decimal(0));
      const agentLine = agentPesos.gt(0)
        ? `Además, con tu aprobación pagué o envié por ti ${cop(agentPesos)} (escribe *¿qué pagos hiciste?* para ver el detalle).`
        : null;
      if (spent.length === 0) return ['En esta quincena no veo gastos por tu cuenta. ¡Bien ahí!', ...(agentLine ? [agentLine] : [])].join('\n');
      // Total por moneda: pesos y dólares no se suman entre sí
      const totalIn = (c: Currency) =>
        spent.filter((t) => t.amount.currency === c).reduce((s, t) => s.plus(t.amount.amount), new Decimal(0));
      const totals = [
        ...(totalIn('COLt').gt(0) ? [cop(totalIn('COLt'))] : []),
        ...(totalIn('USDT').gt(0) ? [usd(totalIn('USDT'))] : []),
      ].join(' y ');
      const top = spent.slice(0, 5).map((t) => `• ${t.description ?? t.counterparty ?? 'Gasto'}: ${money(t.amount)}`);
      return [`En esta quincena gastaste ${totals} por tu cuenta. Lo último:`, ...top, ...(agentLine ? [agentLine] : [])].join('\n');
    }

    case 'rules':
      return 'Escribe *reglas* para ver lo que hago con tu plata.';

    case 'reminders': {
      const now = deps.now();
      const bills = deps
        .bills(userId)
        .map((b) => ({ b, due: nextDueDate(b.dueDay, now) }))
        .sort((x, y) => x.due.localeCompare(y.due));
      if (bills.length === 0) return 'No tienes pagos guardados. Agrégalos así: *recuérdame pagar Netflix el 4*.';
      const lines = bills.slice(0, 6).map(({ b, due }) => {
        const days = daysUntil(due, now);
        const when = days === 0 ? 'hoy' : days === 1 ? 'mañana' : `el ${dueDateText(due)}`;
        const amount = b.amount ? `, ${money({ amount: b.amount, currency: b.currency })}` : '';
        return `• ${b.name}${amount}: vence ${when}`;
      });
      return ['Tus próximos pagos:', ...lines, 'Te aviso un día antes de cada uno.'].join('\n');
    }
  }
}
