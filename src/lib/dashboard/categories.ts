// Categorías del resumen (como las columnas de Resumen.xlsx, ajustadas a la vida de Laura) y fuentes de
// ingreso. Se asignan con reglas fijas sobre la descripción y el comercio: sin IA, siempre igual.
// Sin dependencias de servidor: la página del resumen también usa los nombres y colores.

export const EXPENSE_CATEGORIES = [
  { id: 'casa', label: 'Casa', color: '#8b5cf6' },
  { id: 'servicios', label: 'Servicios', color: '#a98bff' },
  { id: 'comida', label: 'Comida', color: '#3ddc97' },
  { id: 'transporte', label: 'Transporte', color: '#22d3ee' },
  { id: 'salud', label: 'Salud', color: '#f472b6' },
  { id: 'compras', label: 'Compras', color: '#f5a524' },
  { id: 'entretenimiento', label: 'Entretenimiento', color: '#ff6b6b' },
  { id: 'imprevistos', label: 'Imprevistos', color: '#fde68a' },
  { id: 'otros', label: 'Otros', color: '#9ca3af' },
] as const;
export type CategoryId = (typeof EXPENSE_CATEGORIES)[number]['id'];

export const INCOME_SOURCES = [
  { id: 'trabajo', label: 'Trabajo', color: '#3ddc97' },
  { id: 'rendimientos', label: 'Rendimientos', color: '#a98bff' },
  { id: 'otros', label: 'Otros', color: '#9ca3af' },
] as const;
export type SourceId = (typeof INCOME_SOURCES)[number]['id'];

const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// En orden: la primera que coincide gana (Netflix es entretenimiento aunque sea una suscripción)
const EXPENSE_RULES: [CategoryId, RegExp][] = [
  ['entretenimiento', /netflix|spotify|disney|cine|concierto|teatro|\bbar\b|rumba|steam|videojuego|evento/],
  ['casa', /arriendo|administracion|hipoteca|\bcasa\b|cerezos|aseo hogar|muebles/],
  ['servicios', /internet|conexion hogar|acueducto|\bagua\b|\bluz\b|energia|enel|gas natural|vanti|celular|plan de datos|claro|movistar|tigo|\betb\b/],
  ['comida', /mercado(?! libre)|supermercado|exito|carulla|\bd1\b|\bara\b|olimpica|restaurante|almuerzo|cena|domicilio|rappi|cafe|panaderia|juan valdez|comida|javeriano/],
  ['transporte', /taxi|uber|didi|cabify|transmilenio|tullave|\bsitp\b|gasolina|parqueadero|\bbus\b|peaje|avianca|vuelo|\bcda\b/],
  ['salud', /drogueria|farmacia|\beps\b|medic|odontolog|laboratorio|gimnasio|optica/],
  ['compras', /ropa|tienda|falabella|mercado libre|amazon|temu|papeler|panamericana|libreria|zapatos|regalo|ebanx/],
  ['imprevistos', /reparacion|multa|emergencia|imprevisto|arreglo|cerrajer/],
];

export function categorize(text: string): CategoryId {
  const t = sinTildes(text);
  return EXPENSE_RULES.find(([, re]) => re.test(t))?.[0] ?? 'otros';
}

export function incomeSource(text: string): SourceId {
  const t = sinTildes(text);
  if (/rendimiento|interes|cashback/.test(t)) return 'rendimientos';
  if (/pago|proyecto|cliente|nomina|honorario|freelance|factura|estudio|contrato|\busd\b|dolares/.test(t)) return 'trabajo';
  return 'otros';
}

export const categoryOf = (id: CategoryId) => EXPENSE_CATEGORIES.find((c) => c.id === id)!;
export const sourceOf = (id: SourceId) => INCOME_SOURCES.find((s) => s.id === id)!;
