// Categorías del resumen en el chat (D24): Francisco las consulta y las cambia hablando con el agente, con las
// mismas reglas que la sección "Tus categorías" de /resumen. Solo entiende frases sobre categorías; lo demás
// (o una categoría que no existe) sigue al router de siempre. No mueve plata.
import type { Category } from '@/lib/dashboard/categories';
import type { CategoryInput, CategoryResult } from '@/lib/dashboard/category-store';
import { parseAmountCop } from './amount';
import { formatMoney } from './router';

export type CategorySpending = {
  monthLabel: string; // "noviembre"
  month: Record<string, string>; // id → pesos del mes actual
  year: Record<string, string>; // id → pesos del año
};

export type CategoryChatDeps = {
  list(): Category[];
  add(input: CategoryInput): CategoryResult;
  update(id: string, input: CategoryInput): CategoryResult;
  addKeywords(id: string, keywords: string[]): CategoryResult;
  remove(id: string): CategoryResult;
  spending(userId: string): Promise<CategorySpending>;
};

export type CategoryIntent =
  | { type: 'list' }
  | { type: 'spend'; name: string }
  | { type: 'create'; label: string; keywords?: string }
  | { type: 'rename'; from: string; to: string }
  | { type: 'keyword'; keyword: string; to: string }
  | { type: 'budget'; name: string; amount: string | null }
  | { type: 'delete'; name: string };

// Minúsculas y sin tildes, letra por letra: el texto queda del mismo largo y se puede recortar el original
const fold = (s: string) =>
  [...s].map((ch) => ch.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase() || ch).join('');

/** Recorta del texto original lo que el patrón encontró en el texto sin tildes (para conservar "Educación"). */
function original(text: string, folded: string, piece: string): string {
  const i = folded.indexOf(piece);
  return (i >= 0 ? text.slice(i, i + piece.length) : piece).trim();
}

const clean = (s: string) => s.replace(/^["'«“]+|["'»”.!?¡¿]+$/g, '').trim();
const capital = (s: string) => (s ? s[0].toLocaleUpperCase('es') + s.slice(1) : s);

// Palabras que no sirven como palabra clave ("eso es de comida" no dice qué gasto es)
const VAGUE = new Set(['eso', 'esto', 'esa', 'ese', 'esos', 'esas', 'todo', 'eso tambien', 'este gasto', 'ese gasto', 'lo ultimo', 'el ultimo']);

/** Qué pide Francisco sobre sus categorías, o null si el mensaje no es de categorías. */
export function parseCategoryIntent(text: string): CategoryIntent | null {
  const raw = text.trim().replace(/\s+/g, ' ');
  const f = fold(raw).replace(/[¿?¡!.]+$/g, '').replace(/^[¿¡]+/, '');
  const off = fold(raw).length - fold(raw).replace(/^[¿¡]+/, '').length;
  const pick = (piece: string) => clean(original(raw.slice(off), f, piece));

  if (/^(mis |ver |ver mis |cuales son mis |que )?categorias( tengo)?$/.test(f)) return { type: 'list' };

  let m = /^cuanto (?:he |llevo )?(?:gaste|gastado|gasto|llevo)(?: este mes| en el ano| este ano)? en (?:la categoria |mi categoria )?(.+?)(?: este mes| en el ano| este ano)?$/.exec(f);
  if (m) return { type: 'spend', name: pick(m[1]) };

  m = /^(?:crea|crear|creame|agrega|agregar|anade|haz|hazme|nueva)(?: la| una| me una)?(?: nueva)? categoria(?: nueva)?(?: llamada| que se llame| de)? (.+?)(?: con (?:las palabras(?: clave)? |palabras(?: clave)? )?(.+))?$/.exec(f);
  if (m) return { type: 'create', label: capital(pick(m[1])), keywords: m[2] ? pick(m[2]) : undefined };

  m = /^(?:renombra|cambia(?:le)? el nombre (?:de|a)|cambiale el nombre a)(?: la categoria)? (.+?) (?:a|por|para que se llame) (.+)$/.exec(f);
  if (m) return { type: 'rename', from: pick(m[1]), to: capital(pick(m[2])) };

  m = /^(?:presupuesto|ponle (?:un )?presupuesto|pon (?:un )?presupuesto|define (?:el )?presupuesto|cambia el presupuesto)(?: mensual)? (?:de|para|a) (.+?) (?:en |de |a |por )?(\$?\s?\d[\d.,]*\s*(?:mil|millones|millon|k|m)?)$/.exec(f);
  if (m) return { type: 'budget', name: pick(m[1]), amount: parseAmountCop(m[2]) };
  m = /^(?:quita|borra|elimina)(?:le)? el presupuesto (?:de|a) (.+)$/.exec(f);
  if (m) return { type: 'budget', name: pick(m[1]), amount: null };

  m = /^(?:borra|elimina|quita)(?: la)? categoria (.+)$/.exec(f);
  if (m) return { type: 'delete', name: pick(m[1]) };

  // "pon Netflix en Suscripciones", "los gastos de Rappi van en Comida"
  m = /^(?:pon|mete|clasifica|manda|mueve|deja)(?: los gastos de| lo de| todo lo de)? (.+?) (?:en|a|como) (?:la categoria |mi categoria )?(.+)$/.exec(f) ??
    /^(?:los gastos de |lo de )?(.+?) (?:va|van|cuenta|cuentan|es|son) (?:en|como|de) (?:la categoria )?(.+)$/.exec(f);
  if (m && !/\d/.test(m[1]) && m[1].length >= 3 && !VAGUE.has(m[1])) return { type: 'keyword', keyword: pick(m[1]), to: pick(m[2]) };

  return null;
}

const cop = (amount: string | number) => formatMoney({ amount: String(amount), currency: 'COLt' }).replace(/,00$/, '');
const fold2 = (s: string) => fold(s).trim();
const find = (cats: Category[], name: string) => cats.find((c) => fold2(c.label) === fold2(name) || c.id === fold2(name));

const DONDE = 'También puedes verlas y cambiarlas en *Resumen → Tus categorías* de la web.';

/** Respuesta del agente a un mensaje de categorías, o null si no es de categorías (sigue el router). */
export async function categoryReply(userId: string, text: string, deps: CategoryChatDeps): Promise<string | null> {
  const intent = parseCategoryIntent(text);
  if (!intent) return null;
  const cats = deps.list();

  switch (intent.type) {
    case 'list': {
      const s = await deps.spending(userId);
      const lines = cats.map((c) => {
        const spent = s.month[c.id] ?? '0';
        const budget = c.budget ? ` de ${cop(c.budget)}` : '';
        return `• ${c.label}: ${cop(spent)}${budget}`;
      });
      return [
        `Tus ${cats.length} categorías y lo que llevas en ${s.monthLabel}:`,
        ...lines,
        'Para cambiarlas dime, por ejemplo: *crea la categoría Mascotas con veterinaria*, *pon Netflix en Servicios* o *presupuesto de comida 1.200.000*.',
      ].join('\n');
    }
    case 'spend': {
      const c = find(cats, intent.name);
      if (!c) return null; // no es una categoría: que lo responda el router (gastos en general)
      const s = await deps.spending(userId);
      const month = Number(s.month[c.id] ?? 0);
      let budget = '';
      if (c.budget) {
        const left = Number(c.budget) - month;
        budget = left >= 0 ? ` De tu presupuesto de ${cop(c.budget)} te quedan ${cop(left)}.` : ` Te pasaste ${cop(-left)} de tu presupuesto de ${cop(c.budget)}.`;
      }
      return `En ${c.label} llevas ${cop(month)} en ${s.monthLabel}.${budget} En lo que va del año: ${cop(s.year[c.id] ?? 0)}.`;
    }
    case 'create': {
      const r = deps.add({ label: intent.label, keywords: intent.keywords });
      if (!r.ok) return `No pude crear la categoría: ${r.error}`;
      const kw = r.category.keywords.length ? ` Le asigno los gastos que digan ${r.category.keywords.map((k) => `*${k}*`).join(', ')}.` : ' Dime qué gastos van ahí, por ejemplo: *pon veterinaria en ' + r.category.label + '*.';
      return `Listo, creé la categoría *${r.category.label}*.${kw} ${DONDE}`;
    }
    case 'rename': {
      const c = find(cats, intent.from);
      if (!c) return `No tienes una categoría llamada ${intent.from}. Escribe *mis categorías* para verlas.`;
      const r = deps.update(c.id, { label: intent.to });
      if (!r.ok) return `No pude cambiar el nombre: ${r.error}`;
      return `Listo: *${c.label}* ahora se llama *${r.category.label}*. Tu resumen y tu Excel ya usan el nombre nuevo.`;
    }
    case 'keyword': {
      const c = find(cats, intent.to);
      if (!c) {
        // Si el destino no es una categoría, puede ser otra cosa ("pon 50 mil en viaje" es una meta): lo ve el router
        return null;
      }
      const r = deps.addKeywords(c.id, [intent.keyword]);
      if (!r.ok) return `No pude moverlo: ${r.error}`;
      return `Hecho: desde ahora los gastos que digan *${intent.keyword.toLowerCase()}* van en *${c.label}*, también los que ya tenías. ${DONDE}`;
    }
    case 'budget': {
      const c = find(cats, intent.name);
      if (!c) return `No tienes una categoría llamada ${intent.name}. Escribe *mis categorías* para verlas.`;
      if (intent.amount !== null && !/^\d+(\.00)?$/.test(intent.amount)) return 'Escribe el presupuesto en pesos enteros, por ejemplo: *presupuesto de comida 1.200.000*.';
      const r = deps.update(c.id, { budget: intent.amount === null ? '' : intent.amount.replace(/\.00$/, '') });
      if (!r.ok) return `No pude guardar el presupuesto: ${r.error}`;
      if (!r.category.budget) return `Le quité el presupuesto a *${c.label}*.`;
      const s = await deps.spending(userId);
      const left = Number(r.category.budget) - Number(s.month[c.id] ?? 0);
      const status = left >= 0 ? `te quedan ${cop(left)} este mes` : `este mes ya te pasaste ${cop(-left)}`;
      return `Listo: el presupuesto de *${c.label}* es ${cop(r.category.budget)} al mes; ${status}. Va también en la fila "Esperado mensual" de tu Excel.`;
    }
    case 'delete': {
      const c = find(cats, intent.name);
      if (!c) return `No tienes una categoría llamada ${intent.name}. Escribe *mis categorías* para verlas.`;
      const r = deps.remove(c.id);
      if (!r.ok) return `No la borré: ${r.error}`;
      const rest = deps.list();
      const fb = rest.find((x) => x.id === 'otros') ?? rest[rest.length - 1];
      return `Borré la categoría *${c.label}*. Sus gastos pasan a *${fb?.label ?? 'Otros'}* hasta que les busques otro lugar.`;
    }
  }
}
