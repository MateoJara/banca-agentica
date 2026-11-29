// Consultas sobre lo que ya pasó, leídas del historial de pagos (tabla `movimientos` de Supabase, D26 y D30):
// "¿qué pagos hizo el agente?", "mis movimientos", "¿cuánto le he enviado a mamá?". Solo lee; no mueve plata.
// `agentMonth` lo usa también la tarjeta "Lo que movió el agente" de /resumen, para que digan lo mismo.
import Decimal from 'decimal.js';
import type { MovementRow } from '@/lib/db/history-store';
import { formatMoney } from '@/lib/format';

export type PeopleDirection = 'sent' | 'received' | 'both';
export type HistoryQuery =
  | { kind: 'agent' }
  | { kind: 'all' }
  | { kind: 'to'; who: string }
  | { kind: 'people'; direction: PeopleDirection };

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
// A quién le envió y de quién recibió plata
const SENT =
  /^(?:a quien(?:es)? (?:le(?:s)? )?(?:he|e|hemos) (?:enviado|mandado|transferido|pagado)|a quien(?:es)? (?:le(?:s)? )?(?:envie|mande|pague|transferi))(?: plata| dinero| platica)?(?: este mes| este ano)?$|^(?:historial|lista) de (?:envios|pagos a personas|transferencias enviadas)$|^a quien(?:es)? le(?:s)? he pagado$/;
const RECEIVED =
  /^(?:quien(?:es)? me (?:ha|han) (?:enviado|mandado|transferido|pagado)|de quien(?:es)? (?:he|e) recibido|quien(?:es)? me (?:envio|mando|pago|transfirio))(?: plata| dinero| platica)?(?: este mes| este ano)?$|^(?:historial|lista) de (?:lo recibido|ingresos por persona|transferencias recibidas)$/;
const BOTH =
  /^(?:historial|lista) de (?:contactos|personas|transferencias|envios y recibidos|a quien le envie y de quien recibi)$|^con quien(?:es)? (?:he|e) (?:movido|cruzado|intercambiado) (?:plata|dinero)$|^a quien le he enviado y de quien he recibido(?: plata| dinero)?$/;

const TO = /^cuanto (?:le )?(?:he|e|hemos) (?:enviado|mandado|pagado|transferido) (?:a|de|en|por) (?:mi |la |el )?(.{2,40})$|^cuanto (?:le )?(?:envie|mande|pague) (?:a|de|en) (?:mi |la |el )?(.{2,40})$/;

// --- Frases libres (sin IA): "dame la lista de usuarios y movimientos pasados", "quiero ver lo que he recibido" ---
// Se busca por palabras clave, no por la frase exacta. Para no robarle frases a otros comandos, hace falta una
// palabra de historial y no puede haber cifras, pedidos de pago ni temas de recordatorios, metas, categorías o chat.
const HIST = /\b(movimientos?|historial|transacciones?|transferencias?|operaciones|extracto|envios|enviado|enviaste|envie|recibido|recibi|recibidos|mandado|pagado|pagos? (pasados|anteriores|hechos|que (he|hice|hiciste))|ingresos y gastos|entradas y salidas|lo que (he|e) (gastado|pagado|enviado|recibido|movido)|lo que (paso|ha pasado)|lo que (hiciste|has hecho|moviste))\b/;
const PERSONAS = /\b(usuarios?|personas?|gente|contactos?|quien|quienes|a quien|de quien|con quien|cada uno|cada persona|belotags?)\b/;
const RECIBIDO = /\b(recibido|recibidos|recibi|recibo|me (ha|han) (enviado|mandado|pagado|transferido)|me (envio|enviaron|mando|mandaron|pago|pagaron|transfirio|transfirieron)|de quien(es)?|entradas?|ingresos?)\b/;
const ENVIADO = /\b(enviado|envie|envios|mandado|mande|transferido|transferi|pagado|pague|le (he|e) |les (he|e) |a quien(es)?|salidas?)\b/;
const DEL_AGENTE = /\b(agente|belita|hiciste|has hecho|moviste|has movido|tu (hiciste|moviste)|por mi)\b/;
const NO_ES_HISTORIAL =
  /\d|\b(mandale|enviale|pasale|pagale|transfierele|divide|recuerdame|recordatorio|pendientes?|tengo que pagar|proximos?|meta|metas|sobre|categoria|categorias|chat|conversacion|mensajes|regla|reglas|resumen|saldo|dolar|cambia|borra|elimina|vacia|guarda)\b/;

function fuzzyHistory(t: string): HistoryQuery | null {
  if (!HIST.test(t) || NO_ES_HISTORIAL.test(t)) return null;
  if (PERSONAS.test(t)) {
    const recibido = RECIBIDO.test(t);
    const enviado = ENVIADO.test(t.replace(RECIBIDO, ' '));
    if (recibido && !enviado) return { kind: 'people', direction: 'received' };
    if (enviado && !recibido && !/\bmovimientos?|historial|transferencias?\b/.test(t)) return { kind: 'people', direction: 'sent' };
    return { kind: 'people', direction: 'both' };
  }
  if (DEL_AGENTE.test(t)) return { kind: 'agent' };
  // "muéstrame lo que he recibido" sin decir de quién: igual es por persona
  if (/\b(recibido|recibi|me (han|ha) (enviado|pagado))\b/.test(t)) return { kind: 'people', direction: 'received' };
  if (/\blo que (he|e) (enviado|mandado)\b/.test(t)) return { kind: 'people', direction: 'sent' };
  return { kind: 'all' };
}

/** Entiende la consulta (sin IA): primero las frases conocidas y después por palabras clave. null si no es del historial. */
export function parseHistoryQuery(text: string | undefined): HistoryQuery | null {
  const strict = parseStrictHistory(text);
  if (strict) return strict;
  return fuzzyHistory(normalize(text ?? ''));
}

function parseStrictHistory(text: string | undefined): HistoryQuery | null {
  const t = normalize(text ?? '');
  if (BOTH.test(t)) return { kind: 'people', direction: 'both' };
  if (SENT.test(t)) return { kind: 'people', direction: 'sent' };
  if (RECEIVED.test(t)) return { kind: 'people', direction: 'received' };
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

// Sin contacto guardado: "@northwind" → "Northwind"
function nameFromTag(tag: string): string {
  const words = tag.replace(/^@/, '').replace(/[._-]+/g, ' ').trim();
  return words ? words[0].toUpperCase() + words.slice(1) : tag;
}

export type Person = { belotag: string; name: string; sent: string; sentCount: number; received: string; receivedCount: number; last: string };

/**
 * Personas con las que Francisco movió plata (por belotag), con lo enviado y lo recibido en pesos, en todo el
 * historial (el de ejemplo del año y lo de la demo). Lo más reciente primero. Los cambios de moneda no cuentan.
 */
export function peopleHistory(rows: readonly MovementRow[], names: ReadonlyMap<string, string> = new Map()): Person[] {
  const people = new Map<string, Person>();
  for (const r of rows) {
    const tag = r.contraparte?.toLowerCase();
    if (!tag?.startsWith('@') || r.estado !== 'success' || r.operacion === 'swap') continue;
    const p = people.get(tag) ?? { belotag: tag, name: names.get(tag) ?? nameFromTag(tag), sent: '0.00', sentCount: 0, received: '0.00', receivedCount: 0, last: r.fecha };
    if (r.tipo === 'gasto') {
      p.sent = new Decimal(p.sent).plus(r.monto_cop).toFixed(2);
      p.sentCount++;
    } else {
      p.received = new Decimal(p.received).plus(r.monto_cop).toFixed(2);
      p.receivedCount++;
    }
    if (Date.parse(r.fecha) > Date.parse(p.last)) p.last = r.fecha;
    people.set(tag, p);
  }
  return [...people.values()].sort((a, b) => Date.parse(b.last) - Date.parse(a.last));
}

const veces = (n: number) => (n === 1 ? '1 vez' : `${n} veces`);
const pesos = (a: string) => formatMoney({ amount: a, currency: 'COLt' });

function peopleReply(direction: PeopleDirection, rows: readonly MovementRow[], names: ReadonlyMap<string, string>): string {
  const all = peopleHistory(rows, names);
  const list = all.filter((p) => (direction === 'sent' ? p.sentCount > 0 : direction === 'received' ? p.receivedCount > 0 : true));
  if (list.length === 0) {
    return direction === 'received'
      ? 'Todavía no veo plata que te hayan enviado otras personas por Belo.'
      : 'Todavía no le has enviado plata a nadie por Belo. Para hacerlo: *mándale 50 mil a mamá*.';
  }
  const head =
    direction === 'sent'
      ? 'A quién le has enviado o pagado plata (todo tu historial):'
      : direction === 'received'
        ? 'Quién te ha enviado plata (todo tu historial):'
        : 'Con quién has movido plata (todo tu historial):';
  const lines = list.slice(0, 10).map((p) => {
    const parts = [
      direction !== 'received' && p.sentCount > 0 ? `le enviaste ${pesos(p.sent)} (${veces(p.sentCount)})` : null,
      direction !== 'sent' && p.receivedCount > 0 ? `te envió ${pesos(p.received)} (${veces(p.receivedCount)})` : null,
    ].filter(Boolean);
    const who = p.name === p.belotag ? p.belotag : `${p.name} (${p.belotag})`;
    return `• ${who}: ${parts.join(' y ')} · último ${fecha.format(new Date(p.last))}`;
  });
  const more = list.length > 10 ? [`…y ${list.length - 10} más en tu historial (/historial).`] : [];
  const hint =
    direction === 'received'
      ? 'Para ver a quién le has enviado tú: *¿a quién le he enviado plata?*'
      : 'Para ver el detalle con una persona: *¿cuánto le he enviado a mamá?*';
  return [head, ...lines, ...more, hint].join('\n');
}

/** La respuesta a la consulta, con las filas del historial de pagos. `names`: belotag → nombre del contacto. */
export function historyReply(
  q: HistoryQuery,
  rows: readonly MovementRow[],
  now: string,
  names: ReadonlyMap<string, string> = new Map(),
): string {
  if (q.kind === 'people') return peopleReply(q.direction, rows, names);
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
