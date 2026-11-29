// Consultas sobre lo que ya pasó, leídas del historial de pagos (tabla `movimientos` de Supabase, D26 y D30):
// "¿qué pagos hizo el agente?", "mis movimientos", "¿cuánto le he enviado a mamá?". Solo lee; no mueve plata.
// `agentMonth` lo usa también la tarjeta "Lo que movió el agente" de /resumen, para que digan lo mismo.
import Decimal from 'decimal.js';
import type { MovementRow } from '@/lib/db/history-store';
import { formatMoney } from '@/lib/format';

export type HistoryQuery = { kind: 'agent' } | { kind: 'all' } | { kind: 'to'; who: string };

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[¿?¡!.,;:*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const AGENT =
  /^(?:que|cuales) (?:pagos|envios|movimientos|operaciones) (?:(?:ha|has) hecho|hiciste|hizo el agente|ha hecho el agente|hizo belita|ha hecho belita)(?: este mes)?$|^(?:que (?:has|ha) movido|que moviste|que hiciste con mi plata|que ha hecho el agente|que hizo el agente)(?: este mes)?$|^(?:mis )?pagos(?: del agente| de este mes| del mes)?$|^(?:que pagos he hecho|que he pagado)(?: este mes)?$/;
const ALL = /^(?:mis |ver |los )?(?:movimientos|historial)(?: del mes| de este mes| de pagos)?$|^(?:que movimientos tengo|ultimos movimientos)$/;
const TO = /^cuanto (?:le )?(?:he|e|hemos) (?:enviado|mandado|pagado|transferido) (?:a|de|en|por) (?:mi |la |el )?(.{2,40})$|^cuanto (?:le )?(?:envie|mande|pague) (?:a|de|en) (?:mi |la |el )?(.{2,40})$/;

/** Entiende la consulta (sin IA). null si no es sobre el historial. */
export function parseHistoryQuery(text: string | undefined): HistoryQuery | null {
  const t = normalize(text ?? '');
  if (AGENT.test(t)) return { kind: 'agent' };
  if (ALL.test(t)) return { kind: 'all' };
  const to = TO.exec(t);
  if (to) {
    // El nombre va al final de la frase: se toma del texto original para no perder las tildes ("mamá")
    const n = (to[1] ?? to[2]).trim().split(' ').length;
    const words = (text ?? '').replace(/[¿?¡!.,;:*]/g, ' ').trim().split(/\s+/);
    return { kind: 'to', who: words.slice(-n).join(' ') };
  }
  return null;
}

const fecha = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' });
const monthOf = (iso: string) =>
  new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', timeZone: 'America/Bogota' }).format(new Date(iso));

const ESTADO: Record<string, string> = {
  success: 'hecho',
  pending: 'Belo lo está procesando',
  awaiting_approval: 'espera tu aprobación',
  failed: 'no se hizo',
};

export type AgentMove = { id: string; at: string; description: string; amount: string; currency: 'COLt' | 'USDT'; kind: 'pago' | 'cambio'; status: string };
export type AgentMonth = { moves: AgentMove[]; paidCop: string; changedUsdt: string; changedCop: string };

/** Lo que movió el agente este mes (lo más nuevo primero) y sus totales de lo que sí se hizo. */
export function agentMonth(rows: readonly MovementRow[], now: string): AgentMonth {
  const month = monthOf(now);
  const moves = rows
    .filter((r) => r.origen === 'agente' && monthOf(r.fecha) === month)
    .sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha))
    .map<AgentMove>((r) => ({
      id: r.id,
      at: r.fecha,
      description: r.descripcion,
      amount: r.monto,
      currency: r.moneda,
      kind: r.operacion === 'swap' ? 'cambio' : 'pago',
      status: r.estado,
    }));
  const done = moves.filter((m) => m.status === 'success');
  const sum = (ms: AgentMove[], f: (m: AgentMove) => string) => ms.reduce((s, m) => s.plus(f(m)), new Decimal(0)).toFixed(2);
  const paid = done.filter((m) => m.kind === 'pago');
  const changed = done.filter((m) => m.kind === 'cambio');
  const copOf = (id: string) => rows.find((r) => r.id === id)?.monto_cop ?? '0';
  return {
    moves,
    paidCop: sum(paid, (m) => copOf(m.id)),
    changedUsdt: sum(changed.filter((m) => m.currency === 'USDT'), (m) => m.amount),
    changedCop: sum(changed.filter((m) => m.currency === 'COLt'), (m) => m.amount),
  };
}

const PIE = 'Todo queda en tu historial (/historial) y cuenta en tu resumen (/resumen).';

function moveLine(m: AgentMove): string {
  const status = ESTADO[m.status] ?? m.status;
  return `• ${fecha.format(new Date(m.at))} · ${m.description}: ${formatMoney({ amount: m.amount, currency: m.currency })} (${status})`;
}

/** La respuesta a la consulta, con las filas del historial de pagos. */
export function historyReply(q: HistoryQuery, rows: readonly MovementRow[], now: string): string {
  if (q.kind === 'agent') {
    const a = agentMonth(rows, now);
    if (a.moves.length === 0) return `Este mes todavía no he movido nada de tu plata. ${PIE}`;
    const totals = [
      new Decimal(a.paidCop).gt(0) ? `pagaste o enviaste ${formatMoney({ amount: a.paidCop, currency: 'COLt' })}` : null,
      new Decimal(a.changedUsdt).gt(0) ? `cambiaste ${formatMoney({ amount: a.changedUsdt, currency: 'USDT' })} a pesos` : null,
      new Decimal(a.changedCop).gt(0) ? `pasaste ${formatMoney({ amount: a.changedCop, currency: 'COLt' })} a dólares` : null,
    ].filter(Boolean);
    const head = totals.length > 0 ? `Este mes, con tu aprobación, ${totals.join(' y ')}:` : 'Esto es lo que te propuse este mes:';
    return [head, ...a.moves.slice(0, 8).map(moveLine), PIE].join('\n');
  }
  if (q.kind === 'all') {
    const month = monthOf(now);
    const last = rows
      .filter((r) => monthOf(r.fecha) === month && r.estado === 'success')
      .sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha))
      .slice(0, 8);
    if (last.length === 0) return `Este mes no veo movimientos todavía. ${PIE}`;
    const lines = last.map((r) => {
      const sign = r.tipo === 'ingreso' ? '+' : '−';
      const who = r.origen === 'agente' ? ' · lo movió el agente' : '';
      return `• ${fecha.format(new Date(r.fecha))} · ${r.descripcion}: ${sign}${formatMoney({ amount: r.monto, currency: r.moneda })}${who}`;
    });
    return ['Tus últimos movimientos del mes:', ...lines, PIE].join('\n');
  }
  // ¿Cuánto le he enviado a…? Por contraparte (belotag) o por la descripción ("Envío a Mamá", "Pago de Internet")
  const who = normalize(q.who).replace(/^@/, '');
  const hits = rows.filter(
    (r) =>
      r.tipo === 'gasto' &&
      r.estado === 'success' &&
      r.operacion !== 'swap' &&
      (normalize(r.contraparte ?? '').replace(/^@/, '').includes(who) || normalize(r.descripcion).includes(who)),
  );
  if (hits.length === 0) return `No encuentro pagos ni envíos a «${q.who}» en tu historial.`;
  const total = hits.reduce((s, r) => s.plus(r.monto_cop), new Decimal(0)).toFixed(2);
  const last = [...hits].sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha))[0];
  const veces = hits.length === 1 ? '1 vez' : `${hits.length} veces`;
  return `A ${q.who} le has pagado o enviado ${formatMoney({ amount: total, currency: 'COLt' })} en total (${veces}). Lo último: ${last.descripcion}, ${formatMoney({ amount: last.monto, currency: last.moneda })} el ${fecha.format(new Date(last.fecha))}.`;
}
