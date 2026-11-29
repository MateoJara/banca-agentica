// Llena la plantilla Resumen.xlsx de Francisco con sus datos (D24): solo se reemplazan datos. Encabezados de
// categorías y fuentes, meses, semanas, filas de Gastos e Ingresos y las cifras "Esperado". Las fórmulas,
// gráficas, estilos y tablas de la plantilla quedan iguales; cada fórmula guarda su valor ya calculado.
import Decimal from 'decimal.js';
import { bogotaDay } from '@/lib/engine/bogota';
import { INCOME_SOURCES, MAX_CATEGORIES, sourceOf } from './categories';
import { Evaluator } from './formula';
import { mondayOf } from './summary';
import { RESUMEN_TEMPLATE_BASE64 } from './template/resumen-template';
import type { Dashboard } from './types';
import { colName, displayValue, esc, parseRef, toSerial, Workbook } from './workbook';

export const SHEETS = {
  mensual: 'Resumen Mensual',
  semanal: 'Resumen Semanal',
  ingresos: 'Resumen Ingresos',
  tarjeta: 'Revisión tarjeta',
  gastosTarjeta: 'Gastos_Tarjeta_de_Credito',
  ingresosDatos: 'Ingresos',
  gastos: 'Gastos',
} as const;

const WEEKS = 53; // filas 2..54 de Resumen Semanal
const SOURCE_SLOTS = 3; // B1:D1 de Resumen Ingresos

export function templateWorkbook(): Workbook {
  return new Workbook(Buffer.from(RESUMEN_TEMPLATE_BASE64, 'base64'));
}

const pad2 = (n: number) => String(n).padStart(2, '0');
// "2026-03-05T08:30:00-05:00" → serie de Excel con la hora de Colombia
function serialOf(iso: string): { stamp: number; day: number } {
  const day = bogotaDay(iso);
  const time = /T(\d{2}):(\d{2})/.exec(new Date(Date.parse(iso) - 5 * 3_600_000).toISOString())!;
  return { stamp: toSerial(day, `${time[1]}:${time[2]}`), day: toSerial(day) };
}
const round = (d: Decimal) => d.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();

export type FilledResumen = { book: Workbook; evaluator: Evaluator };

/** Plantilla con los datos del resumen y todas sus fórmulas calculadas. */
export function fillResumen(d: Dashboard): FilledResumen {
  const book = templateWorkbook();
  const mensual = book.sheet(SHEETS.mensual);
  const semanal = book.sheet(SHEETS.semanal);
  const ingresos = book.sheet(SHEETS.ingresos);
  const tarjeta = book.sheet(SHEETS.tarjeta);
  const gastos = book.sheet(SHEETS.gastos);
  const ingresosDatos = book.sheet(SHEETS.ingresosDatos);

  // 1. Categorías de Francisco en las 12 columnas (las que sobren, vacías)
  const cats = d.categories.slice(0, MAX_CATEGORIES);
  for (let i = 0; i < MAX_CATEGORIES; i++) {
    const label = cats[i]?.label ?? '';
    mensual.set(`${colName(1 + i)}1`, label);
    tarjeta.set(`${colName(1 + i)}1`, label);
    semanal.set(`${colName(2 + i)}1`, label);
  }
  // Fuentes de ingreso
  for (let i = 0; i < SOURCE_SLOTS; i++) ingresos.set(`${colName(1 + i)}1`, INCOME_SOURCES[i]?.label ?? '');

  // 2. Meses del año (1 de cada mes) y semanas de lunes a domingo
  for (let m = 1; m <= 12; m++) {
    const first = toSerial(`${d.year}-${pad2(m)}-01`);
    for (const s of [mensual, ingresos, tarjeta]) s.set(`A${m + 1}`, first);
  }
  const firstMonday = mondayOf(`${d.year}-01-01`);
  for (let w = 0; w < WEEKS; w++) {
    semanal.set(`A${w + 2}`, w + 1);
    semanal.set(`B${w + 2}`, toSerial(firstMonday) + w * 7);
  }

  // 3. Movimientos: gastos en Gastos e ingresos en Ingresos, del más viejo al más nuevo
  const labelOf = new Map(d.categories.map((c) => [c.id, c.label]));
  const ordered = [...d.movements].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const spent = ordered.filter((m) => m.kind === 'gasto');
  const income = ordered.filter((m) => m.kind === 'ingreso');
  spent.forEach((m, i) => {
    const r = i + 2;
    const { stamp, day } = serialOf(m.date);
    gastos.set(`A${r}`, stamp, r === 2 ? '45' : '48');
    gastos.set(`B${r}`, day, r === 2 ? '46' : '49');
    gastos.set(`C${r}`, m.description, '47');
    gastos.set(`D${r}`, Number(m.amount), '47');
    gastos.set(`E${r}`, labelOf.get(m.category ?? '') ?? '', '47');
    gastos.set(`F${r}`, null, '60');
  });
  income.forEach((m, i) => {
    const r = i + 2;
    const { stamp, day } = serialOf(m.date);
    ingresosDatos.set(`A${r}`, stamp, r === 2 ? '45' : '48');
    ingresosDatos.set(`B${r}`, day, r === 2 ? '46' : '49');
    ingresosDatos.set(`C${r}`, m.source ? sourceOf(m.source).label : '', '47');
    ingresosDatos.set(`D${r}`, m.description, '47');
    ingresosDatos.set(`E${r}`, Number(m.amount), '47');
  });
  // Las tablas de la plantilla cubren las filas con datos
  setTableRange(book, 'Form_Responses1', `A1:F${Math.max(2, spent.length + 1)}`);
  setTableRange(book, 'Form_Responses2', `A1:E${Math.max(2, income.length + 1)}`);

  // 4. "Esperado": el presupuesto de cada categoría o, si no tiene, su promedio del año
  const months = Math.max(1, d.months.length);
  cats.forEach((c, i) => {
    const monthly = c.budget ? new Decimal(c.budget) : new Decimal(d.totals.byCategory[c.id] ?? 0).div(months);
    mensual.set(`${colName(1 + i)}17`, round(monthly));
    semanal.set(`${colName(2 + i)}58`, round(monthly.times(12).div(52)));
  });
  for (let i = cats.length; i < MAX_CATEGORIES; i++) {
    mensual.set(`${colName(1 + i)}17`, 0);
    semanal.set(`${colName(2 + i)}58`, 0);
  }
  const incomeMonthly = new Decimal(d.kpis.income).div(months);
  mensual.set('O17', round(incomeMonthly));
  semanal.set('P58', round(incomeMonthly.times(12).div(52)));

  // 5. Excel recalcula al abrir; aquí se calcula todo para los visores que no calculan y para el PDF
  const wbXml = book.text('xl/workbook.xml') ?? '';
  book.setText('xl/workbook.xml', /<calcPr\b/.test(wbXml) ? wbXml.replace(/<calcPr\b[^>]*\/>/, '<calcPr fullCalcOnLoad="1"/>') : wbXml.replace('</workbook>', '<calcPr fullCalcOnLoad="1"/></workbook>'));
  const evaluator = new Evaluator(book);
  evaluator.evaluateAll();
  refreshChartCaches(book, evaluator);
  return { book, evaluator };
}

/** El .xlsx descargable: la plantilla de Francisco con sus datos. */
export function resumenXlsx(d: Dashboard): Buffer {
  return fillResumen(d).book.toBuffer();
}

function setTableRange(book: Workbook, displayName: string, ref: string): void {
  for (const name of book.order) {
    if (!name.startsWith('xl/tables/')) continue;
    const xml = book.text(name) ?? '';
    if (!xml.includes(`displayName="${displayName}"`)) continue;
    book.setText(
      name,
      xml.replace(/(<table\b[^>]*?\bref=")[^"]*(")/, `$1${ref}$2`).replace(/(<autoFilter\b[^>]*?\bref=")[^"]*(")/, `$1${ref}$2`),
    );
  }
}

/** "'Resumen Mensual'!$B$2:$B$13" → { sheet, range } */
export function splitRef(f: string): { sheet: string; range: string } {
  const m = /^(?:'((?:[^']|'')+)'|([^!]+))!(.+)$/.exec(f.trim());
  if (!m) throw new Error(`Referencia de gráfica no válida: ${f}`);
  return { sheet: (m[1] ?? m[2]).replace(/''/g, "'"), range: m[3].replace(/\$/g, '') };
}

/** Valores de una referencia de gráfica: números o el texto que se ve en la celda. */
export function chartValues(book: Workbook, ev: Evaluator, f: string, as: 'num' | 'str'): (number | string)[] {
  const { sheet, range } = splitRef(f);
  const s = book.sheet(sheet);
  const [a, b = a] = range.split(':');
  const ra = parseRef(a);
  const rb = parseRef(b);
  const out: (number | string)[] = [];
  for (let r = ra.row; r <= rb.row; r++) {
    for (let c = ra.col; c <= rb.col; c++) {
      const v = ev.value(sheet, c, r);
      if (as === 'num') out.push(typeof v === 'number' ? v : 0);
      else out.push(displayValue(v, book.formatOf(s.rows.get(r)?.cells.get(c))));
    }
  }
  return out;
}

// Las gráficas de la plantilla traen la caché vacía: se llena con los valores calculados
function refreshChartCaches(book: Workbook, ev: Evaluator): void {
  for (const name of book.order) {
    if (!/^xl\/charts\/chart\d+\.xml$/.test(name)) continue;
    const xml = book.text(name) ?? '';
    const out = xml.replace(
      /<c:(str|num)Ref><c:f>([^<]*)<\/c:f>(?:<c:(?:str|num)Cache\/>|<c:(?:str|num)Cache>[\s\S]*?<\/c:(?:str|num)Cache>)?<\/c:\1Ref>/g,
      (_all, kind: 'str' | 'num', f: string) => {
        const ref = f.replace(/&apos;/g, "'").replace(/&amp;/g, '&');
        let values: (number | string)[];
        try {
          values = chartValues(book, ev, ref, kind);
        } catch {
          return _all;
        }
        const pts = values.map((v, i) => `<c:pt idx="${i}"><c:v>${esc(String(v))}</c:v></c:pt>`).join('');
        const cache =
          kind === 'num'
            ? `<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${values.length}"/>${pts}</c:numCache>`
            : `<c:strCache><c:ptCount val="${values.length}"/>${pts}</c:strCache>`;
        return `<c:${kind}Ref><c:f>${f}</c:f>${cache}</c:${kind}Ref>`;
      },
    );
    if (out !== xml) book.setText(name, out);
  }
}
