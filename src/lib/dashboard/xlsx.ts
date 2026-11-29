// Exporta el resumen a Excel (.xlsx) sin librerías: las mismas hojas de Resumen.xlsx con los datos de Laura,
// montos como números con formato de pesos y los totales como fórmulas SUM, igual que el original.
import Decimal from 'decimal.js';
import { EXPENSE_CATEGORIES, INCOME_SOURCES, categoryOf, sourceOf } from './categories';
import type { Dashboard } from './types';
import { zip } from './zip';

type Cell = { v?: string | number; f?: string; s?: Style };
type Style = 'head' | 'money' | 'moneyBold' | 'text' | 'bold' | 'pct' | 'title' | 'note';
const STYLE_ID: Record<Style, number> = { text: 0, head: 1, money: 2, moneyBold: 3, bold: 4, pct: 5, title: 6, note: 7 };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function columnName(i: number): string {
  let n = i + 1;
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

type Sheet = { name: string; rows: Cell[][]; widths: number[]; freeze?: boolean };

function sheetXml(sheet: Sheet): string {
  const rows = sheet.rows
    .map((row, r) => {
      const cells = row
        .map((c, i) => {
          if (c.v === undefined && !c.f) return '';
          const ref = `${columnName(i)}${r + 1}`;
          const s = STYLE_ID[c.s ?? 'text'];
          // Fórmula con su valor ya calculado: Excel recalcula al abrir y los visores que no calculan muestran el valor
          if (c.f) return `<c r="${ref}" s="${s}"><f>${esc(c.f)}</f>${c.v !== undefined ? `<v>${c.v}</v>` : ''}</c>`;
          if (typeof c.v === 'number' || (typeof c.v === 'string' && c.s && c.s.startsWith('money'))) {
            return `<c r="${ref}" s="${s}"><v>${c.v}</v></c>`;
          }
          return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(String(c.v))}</t></is></c>`;
        })
        .join('');
      return `<row r="${r + 1}">${cells}</row>`;
    })
    .join('');
  const cols = sheet.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  const pane = sheet.freeze
    ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${pane}<cols>${cols}</cols><sheetData>${rows}</sheetData></worksheet>`;
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0"/><numFmt numFmtId="165" formatCode="0.0%"/></numFmts>
<fonts count="5"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="16"/><color rgb="FF5818D7"/><name val="Calibri"/></font><font><i/><sz val="10"/><color rgb="FF666666"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF5818D7"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="8">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="164" fontId="2" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

const head = (labels: string[]): Cell[] => labels.map((v) => ({ v, s: 'head' }));
const money = (v: string): Cell => ({ v, s: 'money' });
// Fila de totales con SUM sobre las filas de datos (2..last), con el valor ya sumado
const totals = (label: string, fromCol: number, toCol: number, rows: Cell[][]): Cell[] => [
  { v: label, s: 'bold' },
  ...Array.from({ length: fromCol - 1 }, () => ({}) as Cell),
  ...Array.from({ length: toCol - fromCol + 1 }, (_, k) => {
    const col = fromCol + k;
    const c = columnName(col);
    const sum = rows.slice(1).reduce((a, r) => a.plus(String(r[col]?.v ?? 0)), new Decimal(0));
    return { f: `SUM(${c}2:${c}${rows.length})`, v: sum.toFixed(2), s: 'moneyBold' as const };
  }),
];

export function dashboardSheets(d: Dashboard): Sheet[] {
  const cats = EXPENSE_CATEGORIES.map((c) => c.id);
  const srcs = INCOME_SOURCES.map((s) => s.id);

  const mensual: Cell[][] = [
    head(['Mes', ...cats.map((c) => categoryOf(c).label), 'Total gasto', 'Ingreso', 'Balance']),
    ...d.months.map((m, i) => {
      const r = i + 2;
      const first = columnName(1);
      const lastCat = columnName(cats.length);
      const tot = columnName(cats.length + 1);
      const ing = columnName(cats.length + 2);
      return [
        { v: `${m.label} ${d.year}` },
        ...cats.map((c) => money(m.byCategory[c])),
        { f: `SUM(${first}${r}:${lastCat}${r})`, v: m.spent, s: 'moneyBold' as const },
        money(m.income),
        { f: `${ing}${r}-${tot}${r}`, v: m.balance, s: 'moneyBold' as const },
      ];
    }),
  ];
  mensual.push(totals('Total', 1, cats.length + 3, mensual));

  const semanal: Cell[][] = [
    head(['Semana', 'Fechas', ...cats.map((c) => categoryOf(c).label), 'Total gasto', 'Ingreso', 'Ahorro bruto']),
    ...d.weeks.map((w, i) => {
      const r = i + 2;
      const tot = columnName(cats.length + 2);
      const ing = columnName(cats.length + 3);
      return [
        { v: w.n },
        { v: w.label },
        ...cats.map((c) => money(w.byCategory[c])),
        { f: `SUM(${columnName(2)}${r}:${columnName(cats.length + 1)}${r})`, v: w.spent, s: 'moneyBold' as const },
        money(w.income),
        { f: `${ing}${r}-${tot}${r}`, v: w.savings, s: 'moneyBold' as const },
      ];
    }),
  ];

  const ingresos: Cell[][] = [
    head(['Mes', ...srcs.map((s) => sourceOf(s).label), 'Ingreso total']),
    ...d.incomeMonths.map((m, i) => [
      { v: `${m.label} ${d.year}` },
      ...srcs.map((s) => money(m.bySource[s])),
      { f: `SUM(${columnName(1)}${i + 2}:${columnName(srcs.length)}${i + 2})`, v: m.total, s: 'moneyBold' as const },
    ]),
  ];
  ingresos.push(totals('Total', 1, srcs.length + 1, ingresos));

  const presupuesto: Cell[][] = [
    head(['Mes', 'Presupuesto', 'Gasto', 'Disponible']),
    ...d.months.map((m, i) => [{ v: `${m.label} ${d.year}` }, money(m.budget), money(m.spent), { f: `B${i + 2}-C${i + 2}`, v: m.budgetLeft, s: 'moneyBold' as const }]),
  ];

  const indicadores: Cell[][] = [
    [{ v: `Resumen ${d.year} · Laura`, s: 'title' }],
    [{ v: 'Datos de ejemplo hasta el inicio de la demo; después, los movimientos de la demo. Banca agéntica (prueba de hackathon).', s: 'note' }],
    [],
    head(['Indicador', 'Valor']),
    [{ v: 'Ingresos del año' }, money(d.kpis.income)],
    [{ v: 'Gastos del año' }, money(d.kpis.spent)],
    [{ v: 'Balance (ingresos − gastos)' }, money(d.kpis.balance)],
    // Como fracción (0,608) con formato de porcentaje: así lo muestran igual Excel, Numbers y Google Sheets
    [{ v: 'Tasa de ahorro' }, { v: d.kpis.savingsRate / 100, s: 'pct' }],
    [{ v: 'Gasto promedio por mes' }, money(d.kpis.avgMonthlySpend)],
    [{ v: 'Categoría con más gasto' }, { v: d.kpis.topCategory ? `${d.kpis.topCategory.label}` : '—' }],
    [{ v: 'Apartado por el agente (aprobado)' }, money(d.kpis.savedByAgent)],
    [{ v: 'Presupuesto del mes' }, money(d.budget)],
    [{ v: 'Meses por encima del presupuesto' }, { v: d.kpis.monthsOverBudget }],
  ];

  const movimientos: Cell[][] = [
    head(['Fecha', 'Descripción', 'Tipo', 'Categoría o fuente', 'Valor', 'Origen']),
    ...d.movements.map((m) => [
      { v: m.date.slice(0, 10) },
      { v: m.description },
      { v: m.kind === 'gasto' ? 'Gasto' : 'Ingreso' },
      { v: m.category ? categoryOf(m.category).label : m.source ? sourceOf(m.source).label : '' },
      money(m.amount),
      { v: m.example ? 'Ejemplo' : 'Demo' },
    ]),
  ];

  const w = (n: number, first = 14) => [first, ...Array(n).fill(14)];
  return [
    { name: 'Indicadores', rows: indicadores, widths: [36, 18] },
    { name: 'Resumen Mensual', rows: mensual, widths: w(cats.length + 3), freeze: true },
    { name: 'Resumen Semanal', rows: semanal, widths: [9, 16, ...Array(cats.length + 3).fill(14)], freeze: true },
    { name: 'Resumen Ingresos', rows: ingresos, widths: w(srcs.length + 1), freeze: true },
    { name: 'Presupuesto', rows: presupuesto, widths: w(3), freeze: true },
    { name: 'Movimientos', rows: movimientos, widths: [12, 40, 10, 18, 14, 10], freeze: true },
  ];
}

export function dashboardXlsx(d: Dashboard): Buffer {
  const sheets = dashboardSheets(d);
  const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets
    .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
    .join('')}</Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets
    .map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join('')}</sheets><calcPr fullCalcOnLoad="1"/></workbook>`;
  const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
    .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
    .join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  return zip([
    { name: '[Content_Types].xml', data: ct },
    { name: '_rels/.rels', data: rels },
    { name: 'xl/workbook.xml', data: workbook },
    { name: 'xl/_rels/workbook.xml.rels', data: wbRels },
    { name: 'xl/styles.xml', data: STYLES },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s) })),
  ]);
}
