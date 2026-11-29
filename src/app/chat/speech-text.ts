// Texto para leer en voz alta. Las voces del navegador leen mal "$1.450.000" ("dólar uno punto…"), así
// que los montos, porcentajes y horas se escriben como se dirían. Solo cambia lo que se escucha: lo que
// se ve en pantalla y lo que sale por WhatsApp no se toca. Funciones puras, sin navegador.

const ONES = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve'];
const TWENTIES = ['veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const TENS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const HUNDREDS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];

// `apoc`: "un" y "veintiún" antes de un sustantivo (un peso, veintiún mil, treinta y un pesos)
function below100(n: number, apoc: boolean): string {
  if (n < 20) return n === 1 && apoc ? 'un' : ONES[n];
  if (n < 30) return n === 21 && apoc ? 'veintiún' : TWENTIES[n - 20];
  const unit = n % 10;
  return unit === 0 ? TENS[Math.floor(n / 10)] : `${TENS[Math.floor(n / 10)]} y ${below100(unit, apoc)}`;
}

function below1000(n: number, apoc: boolean): string {
  if (n === 100) return 'cien';
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return [h ? HUNDREDS[h] : '', rest ? below100(rest, apoc) : ''].filter(Boolean).join(' ');
}

/** 1450000 → "un millón cuatrocientos cincuenta mil". Enteros de 0 a menos de un billón. */
export function numberToSpanish(n: number, apoc = false): string {
  if (!Number.isInteger(n) || n < 0 || n >= 1e12) return String(n);
  if (n === 0) return 'cero';
  const millions = Math.floor(n / 1e6);
  const rest = n % 1e6;
  const thousands = Math.floor(rest / 1000);
  const units = rest % 1000;
  const out: string[] = [];
  if (millions) out.push(millions === 1 ? 'un millón' : `${numberToSpanish(millions, true)} millones`);
  if (thousands) out.push(thousands === 1 ? 'mil' : `${numberToSpanish(thousands, true)} mil`);
  if (units) out.push(below1000(units, apoc));
  return out.join(' ');
}

function pesosToSpeech(digits: string): string {
  const n = Number(digits.replace(/\./g, ''));
  if (!Number.isSafeInteger(n) || n >= 1e12) return `${digits} pesos`;
  // "un millón de pesos", pero "un millón quinientos mil pesos"
  const de = n >= 1e6 && n % 1e6 === 0 ? ' de' : '';
  return `${numberToSpanish(n, true)}${de} ${n === 1 ? 'peso' : 'pesos'}`;
}

/** Texto limpio para leerlo en voz alta: sin *negritas*, links ni viñetas, y con las cifras dichas en palabras. */
export function cleanForSpeech(text: string): string {
  return text
    .replace(/(https?:\/\/\S+|\/aprobar\/\S+|\/reglas)/g, '')
    .replace(/\$\s?(\d{1,3}(?:\.\d{3})+|\d+)/g, (_m, d: string) => pesosToSpeech(d))
    .replace(/(\d{1,3}(?:\.\d{3})*),(\d{2})\s?USDT/g, (_m, i: string, c: string) => {
      const whole = numberToSpanish(Number(i.replace(/\./g, '')), true);
      return `${whole}${c === '00' ? '' : ` con ${numberToSpanish(Number(c), true)}`} dólares digitales`;
    })
    .replace(/\s*\((?:COLt|USDT)\)/g, '')
    .replace(/(\d+(?:,\d+)?)\s?%/g, '$1 por ciento')
    .replace(/\bE\.A\./g, 'efectivo anual')
    .replace(/(\d+(?:,\d+)?) h\b/g, '$1 horas')
    .replace(/(\d+) min\b/g, '$1 minutos')
    .replace(/\*/g, '')
    .replace(/^•\s*/gm, '')
    .replace(/(?<=[:.!?;])[ \t]*\n+\s*/g, ' ') // tras "disponible:" no se agrega otro punto
    .replace(/\s*\n+\s*/g, '. ')
    .replace(/\.\s*\./g, '.')
    .trim();
}

/** Parte el texto en frases de hasta `max` letras. Las voces de Chrome se cortan si el texto es largo. */
export function toSentences(text: string, max = 180): string[] {
  const sentences = text.split(/(?<=[.!?:])\s+/).filter(Boolean);
  const out: string[] = [];
  for (const s of sentences) {
    const last = out.length - 1;
    if (last >= 0 && out[last].length + s.length + 1 <= max) out[last] = `${out[last]} ${s}`;
    else out.push(s);
  }
  return out;
}

export type VoiceInfo = { name: string; lang: string };

/** La mejor voz en español: primero es-CO, luego Latinoamérica, y las de mayor calidad (Google, naturales). */
export function pickVoice<T extends VoiceInfo>(voices: readonly T[]): T | undefined {
  const lang = (v: T) => v.lang.replace('_', '-').toLowerCase();
  const score = (v: T): number => {
    const l = lang(v);
    if (!l.startsWith('es')) return -1;
    const region = l === 'es-co' ? 60 : l === 'es-419' ? 50 : l === 'es-mx' ? 40 : l === 'es-us' ? 35 : l === 'es-ar' ? 30 : l === 'es-es' ? 10 : 5;
    const quality = /natural|neural|premium|enhanced|siri/i.test(v.name) ? 30 : /google/i.test(v.name) ? 20 : /compact|espeak/i.test(v.name) ? -10 : 0;
    return region + quality;
  };
  return voices.map((v) => ({ v, s: score(v) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s)[0]?.v;
}
