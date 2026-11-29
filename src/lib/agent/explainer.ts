// H-21 Explicador: redacta en lenguaje simple cada propuesta, su porqué y su resultado.
// Plantillas fijas: es el respaldo cuando la IA no responde (y por ahora la única versión).
// No calcula montos: solo lee lo que ya calculó el motor (inputs, calculation, balanceAfter).
import Decimal from 'decimal.js';
import type { Currency, Explanation, Money, Operation, Proposal, RuleType } from '@/contratos';
import { dueDateText, usdBillInPesos, type Bill } from '@/lib/engine/bills';
import type { FxRate } from '@/lib/belo/types';
import type { Summary } from '@/lib/engine/summary';
import type { AnswerResult } from '@/lib/orchestrator/orchestrator';
import { formatMoney } from './router';

/** Lo que el explicador necesita de una propuesta (sirve también para el borrador del motor). */
export type ExplainableProposal = Pick<
  Proposal,
  'ruleType' | 'action' | 'amount' | 'to' | 'inputs' | 'calculation' | 'balanceAfter'
>;

/** Tasas de rendimiento anual tal como las da Belo ("0.14" = 14%). */
export type YieldRates = Partial<Record<Currency, string>>;

export const RULE_NAMES: Record<RuleType, string> = {
  idle_balance: 'saldo ocioso',
  round_up: 'redondeo',
  payday: 'quincena',
  income_split: 'reparto de tu pago',
  fx_alert: 'alerta de tasa',
  bill_reminder: 'recordatorio de pago',
  daily_cap: 'tope diario',
  monthly_cap: 'tope mensual',
  manual_transfer: 'pedido tuyo', // H-36, contrato #14 (P1)
};

/** Nombre de la regla para el texto. Si llega un tipo que aún no tiene nombre, no se rompe el mensaje. */
export function ruleName(type: RuleType | string): string {
  return (RULE_NAMES as Record<string, string>)[type] ?? 'pedido tuyo';
}

/** Una línea por cada propuesta que se dejó de lado al crear otra (D15: solo una viva). */
export function supersededLines(ps: readonly Pick<Proposal, 'amount'>[] | undefined): string[] {
  return (ps ?? []).map((p) => `Dejé de lado la propuesta de ${formatMoney(p.amount)}; no se movió nada.`);
}

export const OPCIONES = '¿Lo hago? Dime *sí, adelante*, *después* o *no, gracias*.';

const cop = (amount: string) => formatMoney({ amount, currency: 'COLt' });

/** "4" → "4 h", "4.5" → "4,5 h" */
const hours = (h: string) => `${h.replace('.', ',')} h`;

/** "0.14" → "14%" */
function pct(rate: string): string {
  return `${new Decimal(rate).times(100).toDecimalPlaces(1).toFixed().replace('.', ',')}%`;
}

function actionText(p: ExplainableProposal): string {
  const monto = formatMoney(p.amount);
  switch (p.action) {
    case 'convert':
      return p.to?.currency === 'USDT'
        ? `pasar ${monto} a dólares digitales (USDT)`
        : `pasar ${monto} a pesos digitales (COLt)`;
    case 'transfer_belotag':
      return `enviar ${monto} a ${p.to?.belotag ?? 'tu contacto'}`;
    case 'envelope_only':
      return `apartar ${monto} en tu sobre`;
  }
}

// D12: pasar a USDT se presenta como ahorro en dólares (protege de la devaluación del peso)
export const AHORRO_EN_DOLARES = 'Así una parte de tu ahorro queda en dólares y no pierde valor si el peso baja.';

const toDollars = (p: ExplainableProposal) => p.action === 'convert' && p.to?.currency === 'USDT';

function ratesLine(p: ExplainableProposal, rates?: YieldRates): string | null {
  const tasas =
    rates?.COLt && rates?.USDT ? `rinden ${pct(rates.COLt)} al año y USDT ${pct(rates.USDT)}.` : null;
  // Las dos tasas siempre se muestran (transparencia); en USDT se agrega el porqué
  if (toDollars(p)) return tasas ? `${AHORRO_EN_DOLARES} Tus pesos ${tasas}` : AHORRO_EN_DOLARES;
  return tasas ? `Hoy tus pesos ${tasas}` : null;
}

function balanceAfterText(m: Money): string {
  return m.currency === 'COLt' ? `Te quedarían ${formatMoney(m)} en pesos.` : `Te quedarían ${formatMoney(m)}.`;
}

/** En un cambio de moneda el saldo después es solo lo libre (sin sobres ni colchón): decirlo así, no "en pesos". */
function freeAfterText(m: Money): string {
  return m.currency === 'COLt'
    ? `Te quedarían ${formatMoney(m)} libres, sin tocar tus sobres ni tu colchón.`
    : `Te quedarían ${formatMoney(m)} libres, sin contar tus sobres.`;
}

/** Mensaje corto de la propuesta (≤ 6 líneas para WhatsApp) y su porqué. */
export function explainProposal(p: ExplainableProposal, rates?: YieldRates): Explanation {
  if (p.ruleType === 'income_split') return { short: splitProposalText(p), why: explainWhy(p) };
  if (p.ruleType === 'manual_transfer' && p.action === 'convert' && p.inputs.direction) {
    return { short: manualConvertText(p), why: explainWhy(p) };
  }
  if (p.ruleType === 'manual_transfer' && p.action === 'envelope_only' && p.inputs.goal) {
    return { short: goalDepositText(p), why: explainWhy(p) };
  }
  if (p.ruleType === 'fx_alert') return { short: fxProposalText(p), why: explainWhy(p) };
  if (p.ruleType === 'bill_reminder') return { short: billProposalText(p), why: explainWhy(p) };
  const regla = ruleName(p.ruleType);
  const lines: string[] = [];

  if (p.ruleType === 'idle_balance' && p.inputs.balance && p.inputs.cushion) {
    const excess = new Decimal(p.inputs.balance).minus(p.inputs.cushion).toFixed(2);
    const quieto = p.inputs.elapsedHours ?? p.inputs.idleHours;
    lines.push(
      (quieto ? `Tu saldo lleva ${hours(quieto)} quieto y tienes ` : 'Tienes ') +
        `${cop(excess)} sobre tu colchón de ${cop(p.inputs.cushion)}.`,
    );
  }
  lines.push(`Te propongo ${actionText(p)} (regla: ${regla}).`);
  lines.push(balanceAfterText(p.balanceAfter));
  const tasas = ratesLine(p, rates);
  if (tasas) lines.push(tasas);
  lines.push(OPCIONES + ' Escribe *por qué* para ver la cuenta.');

  return { short: lines.join('\n'), why: explainWhy(p) };
}

// --- D15 Reparto del pago en dólares ---
const usd = (amount: string) => `USD ${formatMoney({ amount, currency: 'USDT' }).replace(' USDT', '').replace(/,00$/, '')}`;

/** Los montos del reparto, leídos de lo que ya calculó el motor (no se recalcula nada aquí). */
function splitParts(p: ExplainableProposal) {
  const i = p.inputs;
  return {
    income: usd(i.income ?? '0'),
    tax: usd(i.tax ?? '0'),
    save: usd(i.save ?? '0'),
    toPesos: usd(p.amount.amount),
    pesos: cop(i.copEquivalent ?? '0'),
    rate: cop(i.rate ?? '0'),
    taxPct: `${(i.taxPercent ?? '0').replace('.', ',')}%`,
    savePct: `${(i.savePercent ?? '0').replace('.', ',')}%`,
    free: i.free && new Decimal(i.free).gt(0) ? usd(i.free) : null,
  };
}

function splitProposalText(p: ExplainableProposal): string {
  const s = splitParts(p);
  return [
    `¡Te llegó tu pago de ${s.income}! Te propongo repartirlo así:`,
    `• Impuestos: ${s.tax} (${s.taxPct}), se quedan en dólares`,
    `• Ahorro: ${s.save} (${s.savePct}), también en dólares`,
    `• Para el mes: ${s.toPesos} a pesos, son ${s.pesos} con el dólar a ${s.rate}`,
    ...(s.free ? [`• Libres: ${s.free} en dólares, te aviso cuando el dólar esté bueno para cambiarlos`] : []),
    OPCIONES,
  ].join('\n');
}

function splitDoneText(p: ExplainableProposal): string {
  const s = splitParts(p);
  return (
    `Hecho: cambié ${s.toPesos} y te llegaron ${s.pesos} en pesos. ` +
    `Aparté ${s.tax} para impuestos y ${s.save} para tu ahorro, en dólares.`
  );
}

function splitWhy(p: ExplainableProposal): string {
  const s = splitParts(p);
  return [
    `Por qué te propuse repartir tu pago de ${s.income}:`,
    `• Regla: ${ruleName(p.ruleType)}. Tú fijaste ${s.taxPct} para impuestos y ${s.savePct} para ahorro.`,
    `• Cuenta: ${p.calculation}.`,
    '• Lo de impuestos y ahorro no se cambia: queda en dólares, marcado en tus sobres.',
    `• Solo cambio a pesos lo que necesitas para el mes, con la tasa de hoy (${s.rate}).`,
    ...(s.free ? [`• ${s.free} quedan libres en dólares: no cambio todo de una vez, te aviso cuando la tasa convenga.`] : []),
    'Nada se mueve sin tu aprobación en Belo.',
  ].join('\n');
}

// --- Cerebro v2: pedidos directos ("cambia 100 dólares a pesos", "aparta 200 mil para el viaje") ---
function manualConvertText(p: ExplainableProposal): string {
  const i = p.inputs;
  const toCop = i.direction === 'to_cop';
  const sale = toCop ? usd(p.amount.amount) : cop(p.amount.amount);
  const recibe = toCop ? cop(i.received ?? '0') : usd(i.received ?? '0');
  const alPromedio = toCop ? cop(i.receivedAtAvg ?? '0') : usd(i.receivedAtAvg ?? '0');
  return [
    `Te propongo cambiar ${sale} a ${toCop ? 'pesos' : 'dólares'}: con el dólar a ${cop(i.rate ?? '0')} recibes ${recibe}.`,
    `Al promedio del mes (${cop(i.avg30d ?? '0')}) serían ${alPromedio}. ${freeAfterText(p.balanceAfter)}`,
    OPCIONES,
  ].join('\n');
}

function goalDepositText(p: ExplainableProposal): string {
  const monto = p.amount.currency === 'COLt' ? cop(p.amount.amount) : usd(p.amount.amount);
  return [
    `Te propongo apartar ${monto} para tu meta ${p.inputs.goal}.`,
    'Es un sobre: la plata sigue en tu cuenta y solo queda marcada para esa meta.',
    OPCIONES,
  ].join('\n');
}

// --- D15 Resumen quincenal ---
/** ≤ 6 líneas. Las cifras vienen del motor (engine/summary); aquí solo se escriben. */
export function summaryText(s: Summary, envelopeName: (id: string) => string): string {
  const [, m, from] = s.period.from.split('-');
  const to = s.period.to.split('-')[2];
  const lines = [`Tu resumen de la quincena (${Number(from)} al ${Number(to)} ${MONTH_NAMES[Number(m) - 1]}):`];
  const income = new Decimal(s.incomeUsdt);
  const converted = new Decimal(s.convertedUsdt);
  if (income.gt(0) || converted.gt(0)) {
    lines.push(
      `• Te entraron ${usd(s.incomeUsdt)}` +
        (converted.gt(0) ? ` y cambiaste ${usd(s.convertedUsdt)} a pesos (${cop(s.convertedCop)})` : ''),
    );
  }
  const saved = s.savedByEnvelope.filter((e) => new Decimal(e.amount).gt(0));
  if (saved.length) {
    lines.push(
      '• Apartaste ' +
        saved
          .map((e) => `${e.currency === 'USDT' ? usd(e.amount) : cop(e.amount)} para ${envelopeName(e.envelopeId).toLowerCase()}`)
          .join(' y '),
    );
  }
  if (s.bills.length) lines.push(`• Pagaste ${s.bills.map((b) => `${b.name} (${cop(b.amount)})`).join(' y ')}`);
  if (new Decimal(s.spentCop).gt(0)) lines.push(`• Gastaste ${cop(s.spentCop)} por tu cuenta`);
  const saldo = s.balances.map((b) => formatMoney({ amount: b.available, currency: b.currency })).join(' y ');
  lines.push(`Hoy tienes ${saldo}. Escribe *metas* para ver cómo vas.`);
  if (lines.length === 2) lines.splice(1, 0, '• Fue una quincena tranquila: no hubo movimientos del agente.');
  return lines.join('\n');
}

const MONTH_NAMES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// --- D15 Recordatorios creados desde el chat y avisos de pagos sin belotag ---
export function reminderSavedText(b: Bill): string {
  const monto = b.amount ? ` de ${formatMoney({ amount: b.amount, currency: b.currency })}` : '';
  return (
    `Listo, guardé tu recordatorio: ${b.name}${monto}, el ${b.dueDay} de cada mes. Te aviso un día antes.` +
    (b.currency === 'USDT' ? ' Como es en dólares, ese día te digo cuánto te sale en pesos con la tasa del momento.' : '')
  );
}

export function billNoticeText(b: Bill, dueDate: string, daysLeft: number, fx?: FxRate): string {
  const lines = [`Te recuerdo: ${b.name} ${whenText(String(daysLeft))} (${dueDateText(dueDate)}).`];
  if (b.amount && b.currency === 'USDT' && fx) {
    const p = usdBillInPesos(b.amount, fx.copPerUsdt, fx.avg30d);
    const alto = new Decimal(fx.copPerUsdt).gt(fx.avg30d);
    lines.push(
      `Son ${usd(b.amount)}: con el dólar de hoy (${cop(fx.copPerUsdt)}) te salen ${cop(p.today)}; al promedio del mes (${cop(fx.avg30d)}) serían ${cop(p.atAvg)}.`,
    );
    lines.push(
      alto
        ? 'Hoy el dólar está alto: si lo pagas con tus dólares libres, no tienes que comprar dólares caros.'
        : 'Hoy el dólar está bajo: si lo vas a pagar con pesos, hoy te sale más barato que al promedio.',
    );
  } else if (b.amount) {
    lines.push(`Son ${formatMoney({ amount: b.amount, currency: b.currency })}.`);
  }
  lines.push('Ese pago lo haces tú; yo solo te aviso.');
  return lines.join('\n');
}

// --- D15 Recordatorio de pago ---
function whenText(daysLeft?: string): string {
  if (daysLeft === '0') return 'vence hoy';
  if (daysLeft === '1') return 'vence mañana';
  return `vence en ${daysLeft ?? '?'} días`;
}

function billProposalText(p: ExplainableProposal): string {
  const i = p.inputs;
  return [
    `Te recuerdo: ${i.bill ?? 'un pago'} ${whenText(i.daysLeft)} (${dueDateText(i.dueDate ?? '')}).`,
    `Son ${formatMoney(p.amount)} a ${p.to?.belotag ?? 'tu contacto'}. ${balanceAfterText(p.balanceAfter)}`,
    `¿Lo pago ya? Dime *sí, adelante*, *después* o *no, gracias*.`,
  ].join('\n');
}

function billWhy(p: ExplainableProposal): string {
  const i = p.inputs;
  return [
    `Por qué te recordé ${i.bill ?? 'este pago'}:`,
    `• Regla: ${ruleName(p.ruleType)}. Te aviso un día antes de que venza cada pago fijo.`,
    `• Cuenta: ${p.calculation}.`,
    `• ${balanceAfterText(p.balanceAfter)}`,
    'Si me dices que sí, va por belotag con la aprobación de siempre en Belo.',
  ].join('\n');
}

// --- D15 Alerta de tasa ---
function fxParts(p: ExplainableProposal) {
  const i = p.inputs;
  return {
    rate: cop(i.rate ?? '0'),
    avg: cop(i.avg30d ?? '0'),
    above: `${i.abovePercent ?? '0'}%`,
    free: usd(i.free ?? '0'),
    amount: usd(p.amount.amount),
    pesos: cop(i.copEquivalent ?? '0'),
    extra: cop(i.extraVsAvg ?? '0'),
    pct: `${(i.convertPercent ?? '0').replace('.', ',')}%`,
  };
}

function fxProposalText(p: ExplainableProposal): string {
  const s = fxParts(p);
  return [
    `Ojo: el dólar está a ${s.rate}, ${s.above} por encima del promedio del mes (${s.avg}).`,
    `Tienes ${s.free} libres, sin contar impuestos ni ahorro.`,
    `Te propongo cambiar ${s.amount} hoy: recibes ${s.pesos}, unos ${s.extra} más que al promedio.`,
    'No sé si va a seguir subiendo, por eso solo una parte.',
    OPCIONES,
  ].join('\n');
}

function fxWhy(p: ExplainableProposal): string {
  const s = fxParts(p);
  return [
    `Por qué te propuse cambiar ${s.amount} a pesos:`,
    `• Regla: ${ruleName(p.ruleType)}. Te aviso cuando el dólar pasa el promedio del mes y propongo cambiar el ${s.pct} de lo libre.`,
    `• Cuenta: ${p.calculation}.`,
    '• Lo que tienes en tus sobres de impuestos y ahorro no lo toco.',
    'Es una comparación con el promedio, no una predicción. Nada se mueve sin tu aprobación en Belo.',
  ].join('\n');
}

// null = dato interno que no se le muestra a Francisco ("kind: send" salía tal cual en el por qué)
const INPUT_LABELS: Record<string, (v: string) => string | null> = {
  balance: (v) => `saldo ${cop(v)}`,
  cushion: (v) => `colchón ${cop(v)}`,
  elapsedHours: (v) => `${hours(v)} sin movimiento`,
  idleHours: (v) => `la regla pide ${hours(v)}`,
  percent: (v) => `apartar el ${v.replace('.', ',')}%`,
  kind: () => null,
  contact: (v) => `contacto ${v}`,
  belotag: (v) => `belotag ${v}`,
  total: (v) => `cuenta total ${cop(v)}`,
  people: (v) => `entre ${v} personas`,
  desde: (v) => `desde ${v}`,
  hacia: (v) => `hacia ${v}`,
};

/** El "por qué": regla, datos usados y la cuenta paso a paso. */
export function explainWhy(p: ExplainableProposal): string {
  if (p.ruleType === 'income_split') return splitWhy(p);
  if (p.ruleType === 'fx_alert') return fxWhy(p);
  if (p.ruleType === 'bill_reminder') return billWhy(p);
  const datos = Object.entries(p.inputs)
    .map(([k, v]) => (INPUT_LABELS[k] ? INPUT_LABELS[k](v) : `${k}: ${v}`))
    .filter((d): d is string => d !== null);
  const lines = [`Por qué te propuse ${actionText(p)}:`, `• Regla: ${ruleName(p.ruleType)}.`];
  if (datos.length) lines.push(`• Datos: ${datos.join(' · ')}.`);
  if (p.calculation) lines.push(`• Cuenta: ${p.calculation}.`);
  if (toDollars(p)) {
    lines.push('• Para qué: la regla lo pasa a USDT para que ese ahorro quede en dólares y no pierda valor si el peso baja.');
  }
  lines.push(`• ${balanceAfterText(p.balanceAfter)}`);
  lines.push('Nada se mueve sin tu aprobación en Belo.');
  return lines.join('\n');
}

/**
 * El mock arma links relativos ("/aprobar/ref"); en WhatsApp solo se abren si son completos.
 * Base: PUBLIC_BASE_URL, o la URL de producción que Vercel pone sola. Sin ninguna, queda relativo
 * (sirve en el chat web).
 */
export function absoluteUrl(url: string, env: Record<string, string | undefined> = process.env): string {
  if (!url.startsWith('/')) return url;
  const base =
    env.PUBLIC_BASE_URL ||
    (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : '');
  return base ? base.replace(/\/+$/, '') + url : url;
}

/** Respuesta a "1", "2" o "3" según lo que hizo el orquestador. */
export function explainAnswer(r: AnswerResult): string {
  switch (r.kind) {
    case 'no_pending':
      return 'No tienes ninguna propuesta pendiente en este momento.';
    case 'awaiting_approval':
      return (
        `Perfecto. Para ${actionText(r.proposal)}, apruébalo en Belo en este link:\n${absoluteUrl(r.operation.approvalUrl)}\n` +
        'El código te llega al correo. Escríbelo solo en Belo, nunca aquí. El link vence en 15 minutos.'
      );
    case 'postponed':
      return 'Listo, te lo dejo pendiente. Si te animas, dime *sí, adelante* antes de que venza.';
    case 'rejected':
      return 'Listo, no muevo nada. Tu saldo sigue igual.';
    case 'expired':
      return 'Esa propuesta ya venció, así que no se movió nada. Te aviso cuando haya otra.';
    case 'belo_error':
      return 'Belo no respondió ahora y no se movió nada. En un momento dime *sí, adelante* otra vez.';
    case 'blocked': // H-23 (P2): otra operación ya ocupó el tope
      return `No lo hice porque pasaría tus topes. Por ahora te quedan ${formatMoney({ amount: r.room, currency: 'COLt' })} disponibles. No se movió nada.`;
    case 'envelope_done': // D12 (P2): sobre virtual, sin pasar por Belo
      return `Listo, aparté ${formatMoney(r.proposal.amount)} en tu sobre. La plata sigue en tus pesos; el sobre solo la marca para tu meta.`;
  }
}

/** Aviso de cómo terminó una operación (para el notificador). */
// D32: lo que movió plata de verdad queda en el historial (Supabase) y en el resumen; se le dice a Francisco
export const EN_EL_HISTORIAL = 'Quedó en tu historial y cuenta en tu resumen.';

export function explainResult(op: Pick<Operation, 'status'>, p: ExplainableProposal): string {
  const text = resultText(op, p);
  return op.status === 'success' && p.action !== 'envelope_only' ? `${text} ${EN_EL_HISTORIAL}` : text;
}

function resultText(op: Pick<Operation, 'status'>, p: ExplainableProposal): string {
  switch (op.status) {
    case 'pending':
      return `Aprobado. Belo está procesando: ${actionText(p)}.`;
    case 'success':
      if (p.ruleType === 'income_split') return splitDoneText(p);
      if (p.ruleType === 'manual_transfer' && p.action === 'convert' && p.inputs.direction) {
        const toCop = p.inputs.direction === 'to_cop';
        return `Hecho: cambié ${toCop ? usd(p.amount.amount) : cop(p.amount.amount)} y te llegaron ${toCop ? cop(p.inputs.received ?? '0') : usd(p.inputs.received ?? '0')}. ${freeAfterText(p.balanceAfter).replace('quedarían', 'quedan')}`;
      }
      if (p.ruleType === 'bill_reminder') {
        return `Hecho: pagué ${p.inputs.bill ?? 'tu pago'}, ${formatMoney(p.amount)} a ${p.to?.belotag ?? 'tu contacto'}. ${balanceAfterText(p.balanceAfter).replace('quedarían', 'quedan')}`;
      }
      if (p.ruleType === 'fx_alert') {
        const s = fxParts(p);
        return `Hecho: cambié ${s.amount} a ${s.rate} y te llegaron ${s.pesos} en pesos.`;
      }
      return `Hecho: se completó ${actionText(p)} (regla: ${ruleName(p.ruleType)}). ${balanceAfterText(p.balanceAfter).replace('quedarían', 'quedan')}`;
    case 'failed':
      return `No se pudo ${actionText(p)}. Tu plata sigue igual.`;
    case 'expired':
      return `La propuesta de ${formatMoney(p.amount)} venció sin aprobarse. No se movió nada.`;
    case 'rejected':
      return 'Listo, no muevo nada. Tu saldo sigue igual.';
    case 'blocked':
      return `No hice la propuesta de ${formatMoney(p.amount)} porque pasaría tus topes.`;
    default:
      return explainProposal(p).short;
  }
}
