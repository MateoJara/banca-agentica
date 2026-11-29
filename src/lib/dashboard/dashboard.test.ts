import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';
import { categorize, DEFAULT_CATEGORIES, hasKeyword, incomeSource, MAX_CATEGORIES, slugFor, type Category } from './categories';
import { pesos, pesosShort, percent } from './format';
import { franciscoHistory2026 } from './history';
import { buildDashboard, mondayOf } from './summary';
import type { DashTx } from './types';

const UNTIL = '2026-11-28T00:00:00-05:00';
const NOW = '2026-11-29T10:00:00-05:00';
const opts = { year: 2026, now: NOW, budget: '3000000', savedByAgent: '360000.00', exampleUntil: UNTIL };
const tx = (date: string, description: string, amount: string, kind: DashTx['kind'] = 'gasto'): DashTx => ({
  id: `${date}-${description}`,
  date: `${date}T12:00:00-05:00`,
  description,
  amount,
  kind,
});
const sumOf = (xs: string[]) => xs.reduce((a, b) => a.plus(b), new Decimal(0));

describe('categorías del resumen', () => {
  it.each([
    ['Arriendo apartamento', 'casa'],
    ['Internet Conexión Hogar', 'servicios'],
    ['Plan de celular', 'servicios'],
    ['Netflix', 'entretenimiento'],
    ['Mercado en el Éxito', 'comida'],
    ['Mercado Libre: audífonos', 'compras'],
    ['Recarga TuLlave', 'transporte'],
    ['Droguería Cruz Verde', 'salud'],
    ['Reparación del portátil', 'imprevistos'],
    ['Reparación de la nevera', 'imprevistos'], // reparacion es más larga que nevera
    ['Vuelo Avianca a Cartagena', 'viajes'],
    ['Regalo de cumpleaños', 'regalos'],
    ['Curso en Platzi', 'educacion'],
    ['Algo que no se sabe', 'otros'],
    ['Barato en la tienda', 'compras'], // bar no coincide dentro de barato
  ])('"%s" → %s', (text, cat) => {
    expect(categorize(text)).toBe(cat);
  });

  it('las fuentes de ingreso: trabajo, rendimientos u otros', () => {
    expect(incomeSource('Pago proyecto en dólares (USD 1.800)')).toBe('trabajo');
    expect(incomeSource('Rendimientos de pesos digitales')).toBe('rendimientos');
    expect(incomeSource('Devolución de una compra')).toBe('otros');
  });

  it('12 categorías de fábrica (las columnas de la plantilla), cada una con su color', () => {
    expect(DEFAULT_CATEGORIES).toHaveLength(MAX_CATEGORIES);
    expect(new Set(DEFAULT_CATEGORIES.map((c) => c.color)).size).toBe(DEFAULT_CATEGORIES.length);
    expect(new Set(DEFAULT_CATEGORIES.map((c) => c.id)).size).toBe(DEFAULT_CATEGORIES.length);
  });

  it('con categorías propias: palabras clave sin tildes y, si nada coincide, la última', () => {
    const mine: Category[] = [
      { id: 'mascotas', label: 'Mascotas', color: '#f472b6', keywords: ['veterinaria', 'purina'] },
      { id: 'resto', label: 'Resto', color: '#9ca3af', keywords: [] },
    ];
    expect(categorize('VETERINARIA San Ángel', mine)).toBe('mascotas');
    expect(categorize('Taxi', mine)).toBe('resto');
    expect(hasKeyword('Pago en Éxito', 'exito')).toBe(true);
    expect(hasKeyword('Nevera nueva', 'nevera')).toBe(true);
    expect(hasKeyword('Barato', 'bar')).toBe(false);
  });

  it('ids para categorías nuevas sin chocar', () => {
    expect(slugFor('Mascotas', [])).toBe('mascotas');
    expect(slugFor('Educación', ['educacion'])).toBe('educacion-2');
    expect(slugFor('¡¡!!', [])).toBe('categoria');
  });
});

describe('historial de ejemplo', () => {
  const h = franciscoHistory2026(UNTIL);

  it('siempre es el mismo (no cambia entre cargas)', () => {
    expect(franciscoHistory2026(UNTIL)).toEqual(h);
  });

  it('va de enero hasta antes del inicio de la demo y todo está marcado como ejemplo', () => {
    expect(h.length).toBeGreaterThan(200);
    expect(h.every((t) => t.example)).toBe(true);
    expect(h.every((t) => t.date >= '2026-01-01' && Date.parse(t.date) < Date.parse(UNTIL))).toBe(true);
  });

  it('montos positivos en pesos con dos decimales e ids únicos', () => {
    expect(h.every((t) => /^\d+\.\d{2}$/.test(t.amount) && Number(t.amount) > 0)).toBe(true);
    expect(new Set(h.map((t) => t.id)).size).toBe(h.length);
  });

  it('un historial más corto es el principio del largo', () => {
    const june = franciscoHistory2026('2026-06-01T00:00:00-05:00');
    expect(june.length).toBeLessThan(h.length);
    expect(june.every((t) => Date.parse(t.date) < Date.parse('2026-06-01T00:00:00-05:00'))).toBe(true);
  });
});

describe('cuentas del resumen', () => {
  const d = buildDashboard(franciscoHistory2026(UNTIL), opts);

  it('meses de enero a hoy y semanas de lunes que cubren el año hasta hoy', () => {
    expect(d.months.map((m) => m.label)).toEqual(['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov']);
    expect(d.weeks[0].start <= '2026-01-01').toBe(true);
    expect(d.weeks.at(-1)!.end >= '2026-11-29').toBe(true);
    for (const w of d.weeks) expect(mondayOf(w.start)).toBe(w.start);
    d.weeks.forEach((w, i) => i > 0 && expect(Date.parse(w.start) - Date.parse(d.weeks[i - 1].start)).toBe(7 * 86_400_000));
  });

  it('el total de cada mes es la suma de sus categorías y balance = ingreso − gasto', () => {
    for (const m of d.months) {
      expect(sumOf(Object.values(m.byCategory)).toFixed(2)).toBe(m.spent);
      expect(new Decimal(m.income).minus(m.spent).toFixed(2)).toBe(m.balance);
      expect(new Decimal(m.budget).minus(m.spent).toFixed(2)).toBe(m.budgetLeft);
    }
  });

  it('meses, semanas y movimientos dan el mismo total del año', () => {
    const spentMovs = sumOf(d.movements.filter((m) => m.kind === 'gasto').map((m) => m.amount));
    const incomeMovs = sumOf(d.movements.filter((m) => m.kind === 'ingreso').map((m) => m.amount));
    expect(sumOf(d.months.map((m) => m.spent)).toFixed(2)).toBe(d.kpis.spent);
    expect(sumOf(d.weeks.map((w) => w.spent)).toFixed(2)).toBe(d.kpis.spent);
    expect(sumOf(d.incomeMonths.map((m) => m.total)).toFixed(2)).toBe(d.kpis.income);
    expect(sumOf(d.weeks.map((w) => w.income)).toFixed(2)).toBe(d.kpis.income);
    expect(spentMovs.toFixed(2)).toBe(d.kpis.spent);
    expect(incomeMovs.toFixed(2)).toBe(d.kpis.income);
  });

  it('las participaciones suman cerca de 100% y van de mayor a menor', () => {
    const total = d.categoriesYear.reduce((a, c) => a + c.share, 0);
    expect(total).toBeGreaterThan(99.5);
    expect(total).toBeLessThan(100.5);
    d.categoriesYear.forEach((c, i) => i > 0 && expect(new Decimal(c.total).lte(d.categoriesYear[i - 1].total)).toBe(true));
    expect(d.kpis.topCategory?.label).toBe(d.categoriesYear[0].label);
  });

  it('la demo se suma a su mes y el futuro no cuenta', () => {
    const live = [tx('2026-11-28', 'Mercado Carulla', '100000.00'), tx('2026-12-15', 'Taxi', '50000.00')];
    const plus = buildDashboard([...franciscoHistory2026(UNTIL), ...live], opts);
    expect(new Decimal(plus.months[10].byCategory.comida).minus(d.months[10].byCategory.comida).toFixed(2)).toBe('100000.00');
    expect(plus.kpis.spent).toBe(new Decimal(d.kpis.spent).plus(100000).toFixed(2));
    expect(plus.movements[0].example).toBeUndefined(); // lo más nuevo va primero
  });

  it('sin movimientos todo queda en cero, sin dividir por cero', () => {
    const empty = buildDashboard([], opts);
    expect(empty.kpis.spent).toBe('0.00');
    expect(empty.kpis.savingsRate).toBe(0);
    expect(empty.kpis.topCategory).toBeNull();
    expect(empty.categoriesYear.every((c) => c.share === 0)).toBe(true);
  });

  it('cuenta los meses en que el gasto pasó el presupuesto', () => {
    const tight = buildDashboard(franciscoHistory2026(UNTIL), { ...opts, budget: '1' });
    expect(tight.kpis.monthsOverBudget).toBe(11);
    expect(d.kpis.monthsOverBudget).toBe(d.months.filter((m) => Number(m.budgetLeft) < 0).length);
  });

  it('mondayOf: semanas de lunes a domingo', () => {
    expect(mondayOf('2026-01-01')).toBe('2025-12-29'); // jueves
    expect(mondayOf('2026-11-29')).toBe('2026-11-23'); // domingo
    expect(mondayOf('2026-11-23')).toBe('2026-11-23');
  });
});

describe('formato de pesos', () => {
  it('pesos sin decimales, con puntos de miles y signo', () => {
    expect(pesos('350000.00')).toBe('$350.000');
    expect(pesos('1234567.5')).toBe('$1.234.568');
    expect(pesos('-12500')).toBe('-$12.500');
    expect(pesos('0.00')).toBe('$0');
  });
  it('cifras cortas para los ejes', () => {
    expect(pesosShort(1_250_000)).toBe('$1,3 M');
    expect(pesosShort(850_000)).toBe('$850 mil');
    expect(pesosShort(900)).toBe('$900');
    expect(percent(12.5)).toBe('12,5%');
  });
});
