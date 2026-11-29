import Decimal from 'decimal.js';
import { inflateRawSync, inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { categorize, EXPENSE_CATEGORIES, incomeSource } from './categories';
import { pesos, pesosShort, percent } from './format';
import { lauraHistory2026 } from './history';
import { dashboardPdf, niceStep, textWidth, winAnsi } from './pdf';
import { buildDashboard, mondayOf } from './summary';
import type { DashTx } from './types';
import { columnName, dashboardSheets, dashboardXlsx } from './xlsx';
import { crc32, zip } from './zip';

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
    ['Algo que no se sabe', 'otros'],
  ])('"%s" → %s', (text, cat) => {
    expect(categorize(text)).toBe(cat);
  });

  it('las fuentes de ingreso: trabajo, rendimientos u otros', () => {
    expect(incomeSource('Pago proyecto en dólares (USD 1.800)')).toBe('trabajo');
    expect(incomeSource('Rendimientos de pesos digitales')).toBe('rendimientos');
    expect(incomeSource('Devolución de una compra')).toBe('otros');
  });

  it('cada categoría tiene un color distinto', () => {
    expect(new Set(EXPENSE_CATEGORIES.map((c) => c.color)).size).toBe(EXPENSE_CATEGORIES.length);
  });
});

describe('historial de ejemplo', () => {
  const h = lauraHistory2026(UNTIL);

  it('siempre es el mismo (no cambia entre cargas)', () => {
    expect(lauraHistory2026(UNTIL)).toEqual(h);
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
    const june = lauraHistory2026('2026-06-01T00:00:00-05:00');
    expect(june.length).toBeLessThan(h.length);
    expect(june.every((t) => Date.parse(t.date) < Date.parse('2026-06-01T00:00:00-05:00'))).toBe(true);
  });
});

describe('cuentas del resumen', () => {
  const d = buildDashboard(lauraHistory2026(UNTIL), opts);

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
    const plus = buildDashboard([...lauraHistory2026(UNTIL), ...live], opts);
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
    const tight = buildDashboard(lauraHistory2026(UNTIL), { ...opts, budget: '1' });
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

// Lee un ZIP (sin librerías) para revisar lo que se exportó
function unzip(buf: Buffer): Map<string, string> {
  const out = new Map<string, string>();
  let p = 0;
  while (buf.readUInt32LE(p) === 0x04034b50) {
    const size = buf.readUInt32LE(p + 18);
    const nameLen = buf.readUInt16LE(p + 26);
    const name = buf.subarray(p + 30, p + 30 + nameLen).toString('utf8');
    const data = buf.subarray(p + 30 + nameLen, p + 30 + nameLen + size);
    const raw = inflateRawSync(data);
    expect(crc32(raw)).toBe(buf.readUInt32LE(p + 14));
    out.set(name, raw.toString('utf8'));
    p += 30 + nameLen + size;
  }
  return out;
}

describe('Excel', () => {
  const d = buildDashboard(lauraHistory2026(UNTIL), opts);

  it('crc32 conocido y columnas de Excel', () => {
    expect(crc32(Buffer.from('123456789'))).toBe(0xcbf43926);
    expect(['A', 'Z', 'AA', 'AZ', 'BA'].map((_, i) => columnName([0, 25, 26, 51, 52][i]))).toEqual(['A', 'Z', 'AA', 'AZ', 'BA']);
  });

  it('el ZIP se puede leer de vuelta', () => {
    const files = unzip(zip([{ name: 'a.txt', data: 'hola ñandú' }, { name: 'b/c.xml', data: '<x/>' }]));
    expect(files.get('a.txt')).toBe('hola ñandú');
    expect(files.get('b/c.xml')).toBe('<x/>');
  });

  it('trae las hojas de Resumen.xlsx más indicadores y movimientos', () => {
    expect(dashboardSheets(d).map((s) => s.name)).toEqual([
      'Indicadores',
      'Resumen Mensual',
      'Resumen Semanal',
      'Resumen Ingresos',
      'Presupuesto',
      'Movimientos',
    ]);
  });

  it('es un .xlsx válido: partes obligatorias, XML bien formado y totales con fórmulas', () => {
    const files = unzip(dashboardXlsx(d));
    for (const part of ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml']) {
      expect(files.has(part)).toBe(true);
    }
    expect([...files.keys()].filter((k) => k.startsWith('xl/worksheets/'))).toHaveLength(6);
    const mensual = files.get('xl/worksheets/sheet2.xml')!;
    // Fórmulas con su valor ya calculado, para los visores que no calculan
    expect(mensual).toContain(`<f>SUM(B2:J2)</f><v>${d.months[0].spent}</v>`); // total de enero
    expect(mensual).toContain(`<f>L2-K2</f><v>${d.months[0].balance}</v>`); // balance de enero
    expect(mensual).toContain(`<f>SUM(B2:B${d.months.length + 1})</f><v>${d.totals.byCategory.casa}</v>`); // fila de totales
    expect(mensual).toContain(`<v>${d.kpis.spent}</v>`);
    expect(mensual).toContain(`<v>${d.months[0].byCategory.casa}</v>`);
    // Nada de caracteres sin escapar en el XML
    for (const [, xml] of files) expect(xml).not.toMatch(/&(?!amp;|lt;|gt;|quot;|apos;)/);
    expect(files.get('xl/worksheets/sheet6.xml')).toContain('Arriendo');
    // La tasa de ahorro va como fracción con formato de porcentaje (no 60,8 con un "%" pegado)
    expect(files.get('xl/styles.xml')).toContain('formatCode="0.0%"');
    expect(files.get('xl/worksheets/sheet1.xml')).toContain(`<v>${d.kpis.savingsRate / 100}</v>`);
  });

  it('el mismo resumen da el mismo archivo', () => {
    expect(dashboardXlsx(d).equals(dashboardXlsx(d))).toBe(true);
  });
});

describe('PDF', () => {
  const d = buildDashboard(lauraHistory2026(UNTIL), opts);
  const pdf = dashboardPdf(d);
  const text = pdf.toString('latin1');

  it('es un PDF con su tabla de referencias correcta', () => {
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    const start = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(start, start + 4)).toBe('xref');
    // Cada entrada del xref apunta al inicio de su objeto
    const entries = [...text.slice(start).matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]));
    entries.forEach((off, i) => expect(text.slice(off, off + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`));
  });

  it('tiene la portada, las tablas mensual, semanal, ingresos y presupuesto', () => {
    const pages = Number(/\/Count (\d+)/.exec(text)![1]);
    expect(pages).toBeGreaterThanOrEqual(5);
    const streams = [...text.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map((m) => inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1'));
    const all = streams.join('\n');
    const hexOf = (s: string) => winAnsi(s).map((b) => b.toString(16).padStart(2, '0')).join('');
    for (const title of ['Resumen mensual', 'Resumen semanal', 'Ingresos por fuente', 'Presupuesto del mes', pesos(d.kpis.income)]) {
      expect(all).toContain(hexOf(title));
    }
  });

  it('textos en WinAnsi: tildes, eñe y guiones', () => {
    expect(winAnsi('ñá–−')).toEqual([0xf1, 0xe1, 0x96, 0x2d]);
    expect(winAnsi('😀')).toEqual([0x3f]);
  });

  it('las cifras se miden con los anchos de Helvetica y el eje usa pasos redondos', () => {
    expect(textWidth("$1.000", 10)).toBeCloseTo((556 * 5 + 278) / 100);
    expect(textWidth("Entretenimiento", 7.5, true)).toBeCloseTo(57.09);
    expect(textWidth("á", 10)).toBe(textWidth("a", 10));
    expect(niceStep(4_300_000)).toBe(2_000_000);
    expect(niceStep(950_000)).toBe(500_000);
  });
});
