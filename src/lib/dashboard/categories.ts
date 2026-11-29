// Categorías de gasto (las 12 columnas de la plantilla Resumen.xlsx) y fuentes de ingreso. Francisco las puede
// cambiar (nombre, color, palabras clave, presupuesto) desde /reglas, /resumen o el chat; estas son las de fábrica.
// Los presupuestos de fábrica suman $3.000.000, los pesos para el mes de su regla de reparto (D28).
// Se asignan con palabras clave sobre la descripción: sin IA, siempre igual. Sin dependencias de servidor:
// la página del resumen también usa los nombres y colores.

export type Category = {
  id: string;
  label: string;
  color: string;
  keywords: string[];
  budget?: string; // presupuesto del mes en pesos ("1200000"); alimenta "Esperado mensual" del Excel
};

/** La plantilla tiene 12 columnas de categorías: no caben más. */
export const MAX_CATEGORIES = 12;
/** Si ninguna palabra clave coincide, el gasto va aquí (o a la última categoría si Francisco la borró). */
export const FALLBACK_ID = 'otros';

/** Colores para categorías: se leen sobre fondo oscuro y sobre papel blanco. */
export const CATEGORY_COLORS = [
  '#8b5cf6', '#a98bff', '#3ddc97', '#22d3ee', '#f472b6', '#f5a524',
  '#ff6b6b', '#60a5fa', '#fb923c', '#34d399', '#fde68a', '#9ca3af',
] as const;

export const DEFAULT_CATEGORIES: readonly Category[] = [
  { id: 'casa', label: 'Casa', color: '#8b5cf6', budget: '1450000', keywords: ['arriendo', 'administracion', 'hipoteca', 'casa', 'cerezos', 'aseo hogar', 'muebles', 'nevera'] },
  {
    id: 'servicios',
    label: 'Servicios',
    color: '#a98bff',
    budget: '200000',
    keywords: ['internet', 'conexion hogar', 'acueducto', 'agua', 'luz', 'energia', 'enel', 'gas natural', 'vanti', 'celular', 'plan de datos', 'claro', 'movistar', 'tigo', 'etb'],
  },
  {
    id: 'comida',
    label: 'Comida',
    color: '#3ddc97',
    budget: '700000',
    keywords: ['mercado', 'supermercado', 'exito', 'carulla', 'd1', 'ara', 'olimpica', 'restaurante', 'almuerzo', 'cena', 'domicilio', 'rappi', 'cafe', 'panaderia', 'juan valdez', 'comida'],
  },
  {
    id: 'transporte',
    label: 'Transporte',
    color: '#22d3ee',
    budget: '150000',
    keywords: ['taxi', 'uber', 'didi', 'cabify', 'transmilenio', 'tullave', 'sitp', 'gasolina', 'parqueadero', 'bus', 'peaje', 'cda'],
  },
  { id: 'salud', label: 'Salud', color: '#f472b6', budget: '150000', keywords: ['drogueria', 'farmacia', 'eps', 'medico', 'medicina', 'medicamentos', 'odontologo', 'laboratorio', 'gimnasio', 'bodytech', 'optica', 'lentes'] },
  { id: 'compras', label: 'Compras', color: '#f5a524', budget: '100000', keywords: ['ropa', 'tienda', 'falabella', 'mercado libre', 'amazon', 'temu', 'zapatos', 'ebanx', 'zara', 'chaqueta'] },
  { id: 'entretenimiento', label: 'Entretenimiento', color: '#ff6b6b', budget: '100000', keywords: ['netflix', 'spotify', 'disney', 'cine', 'concierto', 'teatro', 'bar', 'rumba', 'steam', 'videojuego', 'evento'] },
  { id: 'viajes', label: 'Viajes', color: '#60a5fa', keywords: ['vuelo', 'avianca', 'latam', 'hotel', 'airbnb', 'viaje', 'cartagena', 'hostal'] },
  { id: 'regalos', label: 'Regalos', color: '#fb923c', keywords: ['regalo', 'cumpleanos', 'detalle', 'flores'] },
  { id: 'educacion', label: 'Educación', color: '#34d399', keywords: ['curso', 'libro', 'libreria', 'panamericana', 'papeleria', 'universidad', 'platzi', 'udemy'] },
  { id: 'imprevistos', label: 'Imprevistos', color: '#fde68a', keywords: ['reparacion', 'multa', 'emergencia', 'imprevisto', 'arreglo', 'cerrajero', 'dian', 'declaracion de renta', 'impuesto'] },
  { id: 'otros', label: 'Otros', color: '#9ca3af', budget: '150000', keywords: [] },
];

export const INCOME_SOURCES = [
  { id: 'trabajo', label: 'Trabajo', color: '#3ddc97' },
  { id: 'rendimientos', label: 'Rendimientos', color: '#a98bff' },
  { id: 'otros', label: 'Otros', color: '#9ca3af' },
] as const;
export type SourceId = (typeof INCOME_SOURCES)[number]['id'];

/** Minúsculas, sin tildes y con espacios simples: así se comparan descripciones y palabras clave. */
export const sinTildes = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** ¿La palabra clave aparece como palabra (o frase) completa? "bar" no coincide con "barato". */
export function hasKeyword(text: string, keyword: string): boolean {
  const k = sinTildes(keyword);
  if (!k) return false;
  return new RegExp(`(^|[^a-z0-9])${escapeRe(k)}($|[^a-z0-9])`).test(sinTildes(text));
}

/** La categoría de un gasto: gana la palabra clave más larga que coincida ("mercado libre" antes que "mercado"). */
export function categorize(text: string, categories: readonly Category[] = DEFAULT_CATEGORIES): string {
  let best: { id: string; len: number } | null = null;
  for (const c of categories) {
    for (const k of c.keywords) {
      const len = sinTildes(k).length;
      if (len > (best?.len ?? 0) && hasKeyword(text, k)) best = { id: c.id, len };
    }
  }
  return best?.id ?? fallbackCategory(categories).id;
}

export function fallbackCategory(categories: readonly Category[]): Category {
  return categories.find((c) => c.id === FALLBACK_ID) ?? categories[categories.length - 1] ?? DEFAULT_CATEGORIES[DEFAULT_CATEGORIES.length - 1];
}

export function incomeSource(text: string): SourceId {
  const t = sinTildes(text);
  if (/rendimiento|interes|cashback/.test(t)) return 'rendimientos';
  if (/pago|proyecto|cliente|nomina|honorario|freelance|factura|estudio|contrato|\busd\b|dolares/.test(t)) return 'trabajo';
  return 'otros';
}

export const sourceOf = (id: SourceId) => INCOME_SOURCES.find((s) => s.id === id)!;

/** Id para una categoría nueva a partir de su nombre ("Mascotas" → "mascotas"), sin chocar con las que hay. */
export function slugFor(label: string, taken: readonly string[]): string {
  const base = sinTildes(label).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'categoria';
  let id = base;
  for (let i = 2; taken.includes(id); i++) id = `${base}-${i}`;
  return id;
}

/** Busca una categoría por nombre o id, sin importar tildes ni mayúsculas. */
export function findCategory(categories: readonly Category[], name: string): Category | undefined {
  const n = sinTildes(name);
  return categories.find((c) => sinTildes(c.label) === n || c.id === n);
}
