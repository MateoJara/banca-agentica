// Cerebro v2: frases claras que se entienden sin IA (rápido, y sirven aunque Gemini falle o se demore).
// Solo frases completas y sin ambigüedad; lo demás va a la conversación con IA.
import Decimal from 'decimal.js';
import { parseAmountCop } from './amount';
import type { ToolCommand } from './tools';

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[¿?¡!;:*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    // El punto final y el "porfa" del final no cambian lo que pide: "aparta 200 mil para el viaje, porfa."
    .replace(/[.,]+$/, '')
    .replace(/,?\s*(porfa|por favor|plis|please|gracias)$/, '')
    .replace(/[.,]+$/, '')
    .trim();
}

/** "100", "100,50", "1.000", "2 mil", "1,5 mil" (dólares) → "100.00". null si no hay número. */
function parseUsd(raw: string): string | null {
  const m = /(\d[\d.,]*)\s*(mil|k|millones|millon)?\b/.exec(raw);
  if (!m) return null;
  let n = m[1].replace(/[.,]$/, '');
  const mult = m[2] === 'mil' || m[2] === 'k' ? 1000 : m[2] ? 1_000_000 : 1; // multiplicador, no plata
  if (mult === 1 && /^\d{1,3}([.,]\d{3})+$/.test(n)) n = n.replace(/[.,]/g, '');
  else n = n.replace(',', '.');
  try {
    const d = new Decimal(n).times(mult);
    return d.gt(0) ? d.toDecimalPlaces(2, Decimal.ROUND_DOWN).toFixed(2) : null;
  } catch {
    return null;
  }
}

/** El trozo `found` (ya normalizado) tal como lo escribió Francisco: "viaje a cartagena" → "viaje a Cartagena". */
function originalCase(text: string, found: string): string {
  const base = text.normalize('NFC');
  const plain = base.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  // Sin tildes y con letras precompuestas, `plain` y `base` tienen el mismo largo
  const i = plain.length === base.length ? plain.indexOf(found) : -1;
  return i >= 0 ? base.slice(i, i + found.length) : found;
}

const DOLARES ='(?:dolares|dolar|usd|usdt|lucas gringas|verdes)';

export function parseTool(text: string): ToolCommand | null {
  const t = normalize(text);

  // ¿Cómo está el dólar? / ¿a cómo está el dólar? / tasa del dólar / ¿conviene cambiar?
  if (
    /^(a )?(como|cuanto) (esta|va|anda) (el )?dolar( hoy)?$/.test(t) ||
    /^(la )?tasa( del dolar| de cambio)?( hoy)?$/.test(t) ||
    /^(el )?dolar( hoy)?$/.test(t) ||
    /^(me )?conviene cambiar( dolares| plata)?( hoy| ahora)?$/.test(t) ||
    /^(como|cuanto) (esta|va) (la tasa|el cambio)( hoy)?$/.test(t)
  ) {
    return { type: 'fx' };
  }

  // Quiero ahorrar más / cómo ahorro más
  if (/^(quiero|quisiera|necesito|como (puedo )?)?\s*ahorr(ar|o) mas( plata)?$/.test(t) || /^cuanto (estoy ahorrando|ahorro)$/.test(t)) {
    return { type: 'save_more' };
  }

  // Sube / baja el ahorro (o los impuestos) a 25%
  const pct = /^(?:sube|subir|subele|baja|bajar|bajale|pon|ponle|cambia|cambiar|deja) (?:el |mi |lo del )?(ahorro|impuestos?) (?:a|al|en) (\d{1,2})(?: ?%| por ?ciento)?$/.exec(t);
  if (pct) {
    return { type: 'edit_rule', field: pct[1] === 'ahorro' ? 'savePercent' : 'taxPercent', value: pct[2] };
  }

  // D31: "redondea mis gastos a 5 mil", "pon el redondeo en 20000"
  const round = /^(?:redondea(?:me)?|redondear|(?:sube|baja|pon|ponle|cambia|deja) (?:el )?redondeo) (?:mis gastos |los gastos )?(?:a|al|en|de) (.+)$/.exec(t);
  if (round) {
    const amount = parseAmountCop(round[1]);
    if (amount) return { type: 'edit_rule', field: 'roundMultiple', value: new Decimal(amount).toFixed(0) };
  }
  // D31: "el saldo ocioso a 6 horas", "avísame del saldo quieto cada 8 horas"
  const idle = /\bsaldo (?:ocioso|quieto)\b.*?\b(?:a|cada|en|despues de) (\d{1,2}) horas?$/.exec(t);
  if (idle) return { type: 'edit_rule', field: 'idleHours', value: idle[1] };

  // Cambia 100 dólares a pesos
  const toCop = new RegExp(`^(?:cambia|cambiame|cambiar|pasa|pasame|pasar|convierte|convierteme|vende|vendeme) (.+?) ${DOLARES} a pesos$`).exec(t);
  // "la mitad de mis 100 dolares" o "todo" no es un monto claro: eso lo resuelve la conversacion
  const vague = /\b(mitad|todo|toda|todos|resto|parte|algo|un poco|poquito)\b/.test(t);
  if (toCop && !vague) {
    const amount = parseUsd(toCop[1]);
    if (amount) return { type: 'convert', amount: { amount, currency: 'USDT' }, to: 'COLt' };
  }
  // Pasa 500 mil a dólares
  const toUsd = new RegExp(`^(?:cambia|cambiame|cambiar|pasa|pasame|pasar|convierte|convierteme|compra|comprame) (.+?)(?: pesos)? a ${DOLARES}$`).exec(t);
  if (toUsd && !vague) {
    const amount = parseAmountCop(toUsd[1]);
    if (amount) return { type: 'convert', amount: { amount, currency: 'COLt' }, to: 'USDT' };
  }

  // Aparta 200 mil para el viaje
  const goal = /^(?:aparta|apartame|guarda|guardame|separa|separame|abona|abonale|mete|metele) (.+?) (?:para|a) (?:la meta |mi meta |el |la |mi )?(.{2,40})$/.exec(t);
  if (goal && !vague) {
    const dollars = new RegExp(`\\b${DOLARES}\\b`).test(goal[1]);
    const amount = dollars ? parseUsd(goal[1]) : parseAmountCop(goal[1]);
    if (amount) return { type: 'save_to_goal', goal: goal[2], amount: { amount, currency: dollars ? 'USDT' : 'COLt' } };
  }

  // Quiero ahorrar para un viaje a Cartagena de 2 millones / crea una meta para un computador de 3 millones
  const newGoal = /^(?:quiero|quisiera|voy a|me gustaria|ayudame a) ahorrar para (?:un |una |el |la |mi )?(.{2,40}) (?:de|por|que cuesta|que vale) (.+)$/.exec(t) ??
    /^(?:crea|creame|crear|haz|hazme|abre|abreme) (?:una )?meta (?:para |de )?(?:un |una |el |la |mi )?(.{2,40}) (?:de|por) (.+)$/.exec(t);
  if (newGoal) {
    const dollars = new RegExp(`\\b${DOLARES}\\b`).test(newGoal[2]);
    const amount = dollars ? parseUsd(newGoal[2]) : parseAmountCop(newGoal[2]);
    if (amount) {
      const name = originalCase(text, newGoal[1]).replace(/^./, (c) => c.toUpperCase());
      return { type: 'create_goal', name, target: { amount, currency: dollars ? 'USDT' : 'COLt' } };
    }
  }

  // ¿En qué he gastado? / mis gastos
  if (/^(en que|que) (he )?gast(e|ado)/.test(t) || /^(mis |ver )?gastos( de (esta|la) (quincena|semana))?$/.test(t) || /^cuanto (he )?gast(e|ado)/.test(t)) {
    return { type: 'spending' };
  }

  // ¿Qué pagos tengo? / mis recordatorios
  if (/^(que|cuales) (pagos|cuentas|recordatorios) tengo/.test(t) || /^(mis |ver )?(recordatorios|pagos pendientes|proximos pagos)$/.test(t) || /^que tengo que pagar/.test(t)) {
    return { type: 'reminders' };
  }

  return null;
}
