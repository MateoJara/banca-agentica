// La plantilla Resumen.xlsx llena con los datos de Francisco, sus fórmulas calculadas y su conversión a PDF.
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES, type Category } from './categories';
import { Evaluator, matchesCriterion, shiftFormula, tokenize } from './formula';
import { franciscoHistory2026 } from './history';
import { niceStep, textWidth, winAnsi } from './pdf';
import { buildDashboard } from './summary';
import { fillResumen, resumenXlsx, SHEETS, splitRef, templateWorkbook } from './template-fill';
import { RESUMEN_TEMPLATE_BASE64 } from './template/resumen-template';
import { unzip } from './unzip';
import { colName, displayValue, toSerial, Workbook } from './workbook';
import { workbookPdf } from './workbook-pdf';
import { crc32, zip } from './zip';

const UNTIL = '2026-11-28T00:00:00-05:00';
const opts = { year: 2026, now: '2026-11-29T10:00:00-05:00', budget: '3000000', savedByAgent: '0.00', exampleUntil: UNTIL };
const d = buildDashboard(franciscoHistory2026(UNTIL), opts);
const filled = fillResumen(d);
const n = (s: string) => Number(s);

describe('plantilla', () => {
  it('el base64 del código es exactamente template/Resumen.xlsx', () => {
    const file = readFileSync(new URL('./template/Resumen.xlsx', import.meta.url));
    expect(Buffer.from(RESUMEN_TEMPLATE_BASE64, 'base64').equals(file)).toBe(true);
  });

  it('no trae datos personales: solo encabezados en los textos y nadie en persons', () => {
    const book = templateWorkbook();
    expect(book.sharedStrings.length).toBeLessThan(60);
    expect(book.text('xl/persons/person.xml') ?? '').not.toMatch(/displayName=/);
    expect(book.sheet(SHEETS.gastos).rows.get(2)?.cells.get(2)?.v).toBeUndefined();
  });

  it('tiene las 7 hojas en su orden', () => {
    expect(templateWorkbook().sheets.map((s) => s.name)).toEqual(Object.values(SHEETS).sort((a, b) => order(a) - order(b)));
  });
});
const ORDER = ['Resumen Mensual', 'Resumen Semanal', 'Resumen Ingresos', 'Revisión tarjeta', 'Gastos_Tarjeta_de_Credito', 'Ingresos', 'Gastos'];
const order = (s: string) => ORDER.indexOf(s);

describe('ZIP', () => {
  it('se lee lo que se escribe y detecta un archivo dañado', () => {
    const buf = zip([{ name: 'a.txt', data: 'hola ñandú' }, { name: 'b/c.xml', data: '<x/>' }]);
    expect(unzip(buf).map((f) => [f.name, f.data.toString()])).toEqual([['a.txt', 'hola ñandú'], ['b/c.xml', '<x/>']]);
    expect(crc32(Buffer.from('123456789'))).toBe(0xcbf43926);
    expect(() => unzip(Buffer.from('no es un zip'))).toThrow('No es un archivo ZIP');
  });
});

describe('fórmulas', () => {
  it('desplaza las referencias relativas de una fórmula compartida', () => {
    expect(shiftFormula('sum(B2:M2)', 3, 0)).toBe('sum(B5:M5)');
    expect(shiftFormula('sum(O2-N2)', 1, 0)).toBe('sum(O3-N3)');
    expect(shiftFormula('B17*9', 0, 2)).toBe('D17*9');
    expect(shiftFormula('SUMIFS(Gastos!$D$1:$D1008, Gastos!$E$1:$E1008, "="&B$1)', 1, 1)).toBe(
      'SUMIFS(Gastos!$D$1:$D1009,Gastos!$E$1:$E1009,"="&C$1)',
    );
  });

  it('entiende textos con comillas, hojas con espacios y operadores', () => {
    const kinds = tokenize(`'Resumen Mensual'!$B$2:$B$13 & "a""b" >= 3`).map((t) => t.k);
    expect(kinds).toEqual(['ref', 'op', 'str', 'op', 'num']);
  });

  it('criterios de SUMIFS', () => {
    expect(matchesCriterion(46030, '>=46023')).toBe(true);
    expect(matchesCriterion(46023, '<46023')).toBe(false);
    expect(matchesCriterion('Fecha', '>=46023')).toBe(false); // el encabezado no es fecha
    expect(matchesCriterion('comida', '=Comida')).toBe(true);
    expect(matchesCriterion(null, '=')).toBe(true);
    expect(matchesCriterion('Casa', '<>Comida')).toBe(true);
  });

  it('SUM, SUMIFS, EOMONTH y WEEKDAY sobre un libro pequeño', () => {
    const book = templateWorkbook();
    const g = book.sheet('Gastos');
    g.set('B2', toSerial('2026-02-27'));
    g.set('D2', 100);
    g.set('E2', 'Casa');
    g.set('B3', toSerial('2026-03-01'));
    g.set('D3', 50);
    g.set('E3', 'Casa');
    const m = book.sheet('Resumen Mensual');
    m.set('B1', 'Casa');
    const ev = new Evaluator(book);
    // B3 = febrero: solo el gasto del 27 de febrero (EOMONTH corta el 28)
    expect(ev.value('Resumen Mensual', 1, 3)).toBe(100);
    expect(ev.value('Resumen Mensual', 1, 4)).toBe(50);
    // Semana del lunes 23 feb: WEEKDAY(...,3) la cierra el domingo 1 de marzo
    const s = book.sheet('Resumen Semanal');
    s.set('C1', 'Casa');
    s.set('B2', toSerial('2026-02-23'));
    expect(new Evaluator(book).value('Resumen Semanal', 2, 2)).toBe(150);
  });
});

describe('plantilla llena con los datos de Francisco', () => {
  const { book, evaluator } = filled;
  const mensual = book.sheet(SHEETS.mensual);
  const semanal = book.sheet(SHEETS.semanal);
  const ingresos = book.sheet(SHEETS.ingresos);

  it('las categorías de Francisco van en los encabezados de las tres hojas de categorías', () => {
    d.categories.forEach((c, i) => {
      expect(mensual.valueAt(1 + i, 1)).toBe(c.label);
      expect(semanal.valueAt(2 + i, 1)).toBe(c.label);
      expect(book.sheet(SHEETS.tarjeta).valueAt(1 + i, 1)).toBe(c.label);
    });
    expect(['B1', 'C1', 'D1'].map((r) => ingresos.value(r))).toEqual(['Trabajo', 'Rendimientos', 'Otros']);
  });

  it('las fórmulas de la plantilla dan las mismas cifras que el resumen, mes por mes', () => {
    d.months.forEach((m, i) => {
      const r = i + 2;
      d.categories.forEach((c, k) => expect(evaluator.value(SHEETS.mensual, 1 + k, r)).toBe(n(m.byCategory[c.id])));
      expect(mensual.value(`N${r}`)).toBe(n(m.spent));
      expect(mensual.value(`O${r}`)).toBe(n(m.income));
      expect(mensual.value(`P${r}`)).toBe(n(m.balance));
      expect(ingresos.value(`E${r}`)).toBe(n(m.income));
    });
    expect(mensual.value('N15')).toBe(n(d.kpis.spent));
    expect(ingresos.value('E15')).toBe(n(d.kpis.income));
    expect(mensual.value('P15')).toBe(n(d.kpis.balance));
  });

  it('semanas de lunes a domingo con los mismos totales', () => {
    d.weeks.forEach((w, i) => {
      expect(semanal.value(`B${i + 2}`)).toBe(toSerial(w.start));
      expect(semanal.value(`O${i + 2}`)).toBe(n(w.spent));
    });
    expect(semanal.value('O56')).toBe(n(d.kpis.spent));
  });

  it('ninguna fórmula da error y todas guardan su valor', () => {
    for (const s of book.sheets) for (const c of s.formulaCells()) expect(c.t === 'e' ? `${s.name}!${colName(c.col)}${c.row}` : 'ok').toBe('ok');
  });

  it('Gastos e Ingresos traen cada movimiento con su categoría o fuente', () => {
    const g = book.sheet(SHEETS.gastos);
    const spent = d.movements.filter((m) => m.kind === 'gasto');
    expect(g.value(`C${spent.length + 1}`)).not.toBeNull();
    expect(g.value(`C${spent.length + 2}`)).toBeNull();
    const total = Array.from({ length: spent.length }, (_, i) => g.value(`D${i + 2}`) as number).reduce((a, b) => a + b, 0);
    expect(total).toBe(n(d.kpis.spent));
    expect(g.cell('B2')?.s).toBe('46'); // estilos de la plantilla
    expect(book.text('xl/tables/table3.xml')).toContain(`ref="A1:F${spent.length + 1}"`);
  });

  it('"Esperado mensual": el presupuesto de la categoría o su promedio', () => {
    const cats: Category[] = DEFAULT_CATEGORIES.map((c) => (c.id === 'comida' ? { ...c, budget: '1200000' } : { ...c }));
    const withBudget = fillResumen(buildDashboard(franciscoHistory2026(UNTIL), { ...opts, categories: cats }));
    const m = withBudget.book.sheet(SHEETS.mensual);
    expect(m.value('D17')).toBe(1_200_000); // Comida es la tercera
    expect(m.value('D18')).toBe(1_200_000 * 9); // la fórmula de la plantilla
    expect(mensual.value('B17')).toBe(1_450_000); // Casa trae presupuesto de fábrica (D28)
    const viajes = DEFAULT_CATEGORIES.findIndex((c) => c.id === 'viajes'); // sin presupuesto: su promedio
    const viajesAvg = new Decimal(d.totals.byCategory.viajes).div(d.months.length).toDecimalPlaces(0).toNumber();
    expect(mensual.value(`${String.fromCharCode(66 + viajes)}17`)).toBe(viajesAvg);
  });

  it('con menos categorías, las columnas que sobran quedan vacías y en cero', () => {
    const few: Category[] = [
      { id: 'todo', label: 'Todo', color: '#8b5cf6', keywords: ['mercado'] },
      { id: 'otros', label: 'Otros', color: '#9ca3af', keywords: [] },
    ];
    const f = fillResumen(buildDashboard(franciscoHistory2026(UNTIL), { ...opts, categories: few }));
    const m = f.book.sheet(SHEETS.mensual);
    expect(m.value('B1')).toBe('Todo');
    expect(m.value('D1')).toBeNull();
    expect(m.value('D15')).toBe(0);
    expect(m.value('N15')).toBe(n(d.kpis.spent));
  });

  it('las gráficas guardan los valores calculados', () => {
    const chart1 = book.text('xl/charts/chart1.xml')!;
    const pts = [.../<c:numRef><c:f>'Resumen Mensual'!\$B\$2:\$B\$13<\/c:f><c:numCache>([\s\S]*?)<\/c:numCache>/.exec(chart1)![1].matchAll(/<c:v>([^<]*)<\/c:v>/g)].map((m) => Number(m[1]));
    expect(pts.slice(0, d.months.length)).toEqual(d.months.map((m) => n(m.byCategory[d.categories[0].id])));
    expect(chart1).toContain('<c:v>enero 2026</c:v>');
    expect(splitRef("'Revisión tarjeta'!$B$1:$M$1")).toEqual({ sheet: 'Revisión tarjeta', range: 'B1:M1' });
  });

  it('el .xlsx conserva todo lo demás de la plantilla y Excel recalcula al abrir', () => {
    const out = new Map(unzip(resumenXlsx(d)).map((f) => [f.name, f.data]));
    const tpl = new Map(unzip(Buffer.from(RESUMEN_TEMPLATE_BASE64, 'base64')).map((f) => [f.name, f.data]));
    expect([...out.keys()].sort()).toEqual([...tpl.keys()].sort());
    for (const name of ['xl/styles.xml', 'xl/drawings/drawing1.xml', 'xl/sharedStrings.xml', '[Content_Types].xml']) {
      expect(out.get(name)!.equals(tpl.get(name)!)).toBe(true);
    }
    expect(out.get('xl/workbook.xml')!.toString()).toContain('<calcPr fullCalcOnLoad="1"/>');
    // Las fórmulas siguen ahí, iguales
    const f = (b: Buffer) => [...b.toString().matchAll(/<f\b[^>]*>([^<]*)<\/f>/g)].map((m) => m[1]);
    expect(f(out.get('xl/worksheets/sheet1.xml')!)).toEqual(f(tpl.get('xl/worksheets/sheet1.xml')!));
    // Y el archivo se vuelve a leer sin problemas
    expect(new Workbook(resumenXlsx(d)).sheet(SHEETS.mensual).value('N15')).toBe(n(d.kpis.spent));
  });
});

describe('formato de las celdas (como se ve en Excel)', () => {
  it('fechas en español y pesos con puntos de miles', () => {
    expect(displayValue(46023, { id: 164, code: 'mmmm" "yyyy' })).toBe('enero 2026');
    expect(displayValue(46023, { id: 170, code: 'mmmm' })).toBe('enero');
    expect(displayValue(46020, { id: 166, code: 'd"-"mmm"-"yyyy' })).toBe('29-dic-2025');
    expect(displayValue(toSerial('2026-11-28', '08:30'), { id: 168, code: 'm/d/yyyy h:mm:ss' })).toBe('28/11/2026 08:30');
    expect(displayValue(1234567, { id: 165, code: '_("$"* #,##0.00_)' })).toBe('$ 1.234.567');
    expect(displayValue(-12500, { id: 165, code: '_("$"* #,##0.00_)' })).toBe('-$ 12.500');
    expect(displayValue(0, { id: 165, code: '_("$"* #,##0.00_)' })).toBe('$ -');
    expect(displayValue(25000, { id: 0, code: 'General' })).toBe('25000');
  });
});

describe('PDF: el Excel convertido, con todas sus hojas', () => {
  const pdf = workbookPdf(filled.book, filled.evaluator, 'Resumen 2026 · Francisco');
  const text = pdf.toString('latin1');
  const all = [...text.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map((m) => inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1')).join('\n');
  const hexOf = (s: string) => winAnsi(s).map((b) => b.toString(16).padStart(2, '0')).join('');

  it('es un PDF válido con su tabla de referencias', () => {
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    const start = Number(/startxref\n(\d+)/.exec(text)![1]);
    const entries = [...text.slice(start).matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]));
    entries.forEach((off, i) => expect(text.slice(off, off + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`));
  });

  it('trae las 7 hojas, sus gráficas y las cifras del Excel', () => {
    for (const name of ORDER) expect(all).toContain(hexOf(name));
    expect(all).toContain(hexOf('Hoja 7 de 7'));
    expect(all).toContain(hexOf('Balance por meses'));
    expect(all).toContain(hexOf(displayValue(n(d.kpis.spent), { id: 165, code: '_("$"* #,##0.00_)' }))); // total de gastos, como lo muestra la celda
    expect(all).toContain(hexOf('enero 2026'));
  });

  it('textos en WinAnsi y anchos de Helvetica', () => {
    expect(winAnsi('ñá–−')).toEqual([0xf1, 0xe1, 0x96, 0x2d]);
    expect(winAnsi('😀')).toEqual([0x3f]);
    expect(textWidth('$1.000', 10)).toBeCloseTo((556 * 5 + 278) / 100);
    expect(textWidth('á', 10)).toBe(textWidth('a', 10));
    expect(niceStep(4_300_000)).toBe(2_000_000);
  });
});
