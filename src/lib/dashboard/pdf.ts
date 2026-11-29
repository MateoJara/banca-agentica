// Exporta el resumen a PDF sin librerías: PDF 1.4 con las fuentes estándar Helvetica (WinAnsi), gráficas
// dibujadas con vectores y tablas que siguen en la página siguiente si no caben.
import { deflateSync } from 'node:zlib';
import Decimal from 'decimal.js';
import { EXPENSE_CATEGORIES, INCOME_SOURCES, categoryOf, sourceOf } from './categories';
import { niceStep, pesos, pesosShort, percent } from './format';
import type { Dashboard } from './types';

type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;
const VIOLET = hex('#5818d7');
const MINT = hex('#1fb57a'); // la menta de la app, un poco más oscura para que se lea en papel blanco
const INK = hex('#141414');
const MUTED = hex('#6b6b6b');
const LINE = hex('#e4e4e7');
const SOFT = hex('#f4f1fd');
const RED = hex('#d93a3a');
const WHITE: RGB = [1, 1, 1];

// Caracteres fuera de WinAnsi se cambian por uno parecido; el resto va con su código de Latin-1 / WinAnsi
const WIN_ANSI_EXTRA: Record<string, number> = { '–': 0x96, '—': 0x97, '…': 0x85, '•': 0x95, '€': 0x80, '“': 0x93, '”': 0x94, '‘': 0x91, '’': 0x92 };
export function winAnsi(s: string): number[] {
  const out: number[] = [];
  for (const ch of s.replace(/−/g, '-')) {
    const c = ch.codePointAt(0)!;
    if (WIN_ANSI_EXTRA[ch] !== undefined) out.push(WIN_ANSI_EXTRA[ch]);
    else if (c >= 32 && c <= 126) out.push(c);
    else if (c >= 160 && c <= 255) out.push(c);
    else out.push(0x3f); // "?"
  }
  return out;
}
const pdfString = (s: string) => `<${winAnsi(s).map((b) => b.toString(16).padStart(2, '0')).join('')}>`;

// Anchos de Helvetica y Helvetica-Bold (por mil, de las métricas AFM estándar) para los caracteres 32–126.
// Sirven para alinear a la derecha y para achicar un título que no cabe en su columna.
const W_REG = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556,
  556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778,
  722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222,
  500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const W_BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556,
  556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778,
  722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278,
  556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];
const W_OTHER: Record<string, number> = { '·': 278, '–': 556, '—': 1000, '…': 1000, '•': 350 };

export function textWidth(s: string, size: number, bold = false): number {
  const table = bold ? W_BOLD : W_REG;
  let w = 0;
  // Las letras con tilde miden lo mismo que sin tilde ("á" como "a", "ñ" como "n")
  for (const ch of s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')) {
    const c = ch.charCodeAt(0);
    w += c >= 32 && c <= 126 ? table[c - 32] : (W_OTHER[ch] ?? 556);
  }
  return (w * size) / 1000;
}

class Page {
  ops: string[] = [];
  constructor(
    readonly width: number,
    readonly height: number,
  ) {}
  fill(c: RGB) {
    this.ops.push(`${c.map((v) => v.toFixed(3)).join(' ')} rg`);
  }
  stroke(c: RGB) {
    this.ops.push(`${c.map((v) => v.toFixed(3)).join(' ')} RG`);
  }
  // y medido desde arriba, como en pantalla
  rect(x: number, y: number, w: number, h: number, c: RGB) {
    this.fill(c);
    this.ops.push(`${x.toFixed(2)} ${(this.height - y - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  }
  line(x1: number, y1: number, x2: number, y2: number, c: RGB, w = 0.5) {
    this.stroke(c);
    this.ops.push(`${w} w ${x1.toFixed(2)} ${(this.height - y1).toFixed(2)} m ${x2.toFixed(2)} ${(this.height - y2).toFixed(2)} l S`);
  }
  text(s: string, x: number, y: number, size: number, opts: { bold?: boolean; color?: RGB; align?: 'left' | 'right' | 'center' } = {}) {
    const w = textWidth(s, size, opts.bold);
    const tx = opts.align === 'right' ? x - w : opts.align === 'center' ? x - w / 2 : x;
    this.fill(opts.color ?? INK);
    this.ops.push(`BT /${opts.bold ? 'F2' : 'F1'} ${size} Tf ${tx.toFixed(2)} ${(this.height - y).toFixed(2)} Td ${pdfString(s)} Tj ET`);
  }
}

const PORTRAIT = [595.28, 841.89] as const;
const LANDSCAPE = [841.89, 595.28] as const;
const M = 36; // margen

type Column = { label: string; width: number; align?: 'left' | 'right' };

class Doc {
  pages: Page[] = [];
  constructor(readonly d: Dashboard) {}

  page(size: readonly [number, number], title: string): Page {
    const p = new Page(size[0], size[1]);
    this.pages.push(p);
    p.rect(0, 0, p.width, 6, VIOLET);
    p.text('Banca agéntica · ahorro sobre Belo', M, 26, 8, { color: MUTED });
    p.text(`Resumen ${this.d.year} · Laura`, p.width - M, 26, 8, { color: MUTED, align: 'right' });
    p.text(title, M, 52, 16, { bold: true });
    return p;
  }

  /** Tabla con encabezado violeta; si no cabe, sigue en otra página con el encabezado repetido. */
  table(size: readonly [number, number], title: string, cols: Column[], rows: string[][], total?: string[], top = 70) {
    const fontSize = 7.5;
    const rowH = 13;
    let p = this.page(size, title);
    let y = top;
    const header = () => {
      p.rect(M, y, cols.reduce((a, c) => a + c.width, 0), rowH + 2, VIOLET);
      let x = M;
      for (const c of cols) {
        const tx = c.align === 'right' ? x + c.width - 4 : x + 4;
        // Un título largo ("Entretenimiento") se achica para no montarse sobre la columna de al lado
        const size = Math.min(fontSize, (fontSize * (c.width - 7)) / textWidth(c.label, fontSize, true));
        p.text(c.label, tx, y + 10, size, { bold: true, color: WHITE, align: c.align === 'right' ? 'right' : 'left' });
        x += c.width;
      }
      y += rowH + 2;
    };
    const row = (cells: string[], opts: { bold?: boolean; shade?: boolean }) => {
      const width = cols.reduce((a, c) => a + c.width, 0);
      if (opts.shade) p.rect(M, y, width, rowH, SOFT);
      let x = M;
      cells.forEach((cell, i) => {
        const c = cols[i];
        const neg = c.align === 'right' && cell.startsWith('-');
        const tx = c.align === 'right' ? x + c.width - 4 : x + 4;
        p.text(cell, tx, y + 9, fontSize, { bold: opts.bold, color: neg ? RED : INK, align: c.align === 'right' ? 'right' : 'left' });
        x += c.width;
      });
      p.line(M, y + rowH, M + width, y + rowH, LINE, 0.4);
      y += rowH;
    };
    header();
    rows.forEach((r, i) => {
      if (y + rowH > p.height - M - (total ? rowH : 0)) {
        p = this.page(size, `${title} (continúa)`);
        y = top;
        header();
      }
      row(r, { shade: i % 2 === 1 });
    });
    if (total) row(total, { bold: true });
    return { page: p, y };
  }

  bytes(): Buffer {
    const objs: (string | Buffer)[] = [];
    const add = (o: string | Buffer) => objs.push(o) as number; // número de objeto = posición
    add('<< /Type /Catalog /Pages 2 0 R >>');
    add(''); // páginas: se llena al final
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    add(`<< /Title ${pdfString(`Resumen ${this.d.year} · Laura`)} /Producer (Banca agentica) >>`);
    const kids: number[] = [];
    for (const p of this.pages) {
      const stream = deflateSync(Buffer.from(p.ops.join('\n'), 'latin1'));
      const contentId = add(Buffer.concat([Buffer.from(`<< /Length ${stream.length} /Filter /FlateDecode >>\nstream\n`), stream, Buffer.from('\nendstream')]));
      kids.push(
        add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.width} ${p.height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`),
      );
    }
    objs[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;

    const chunks: Buffer[] = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')];
    let offset = chunks[0].length;
    const offsets: number[] = [];
    objs.forEach((o, i) => {
      const body = typeof o === 'string' ? Buffer.from(o, 'latin1') : o;
      const chunk = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), body, Buffer.from('\nendobj\n')]);
      offsets.push(offset);
      chunks.push(chunk);
      offset += chunk.length;
    });
    const xref = [`xref\n0 ${objs.length + 1}\n`, '0000000000 65535 f \n', ...offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`)].join('');
    chunks.push(Buffer.from(`${xref}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${offset}\n%%EOF\n`));
    return Buffer.concat(chunks);
  }
}

const fecha = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  return `${d} de ${MES[m - 1]} de ${y}`;
};

function overview(doc: Doc) {
  const d = doc.d;
  const p = doc.page(PORTRAIT, `Resumen ${d.year}`);
  p.text(`Al ${fecha(d.now)}. Antes del ${fecha(d.exampleUntil)} es historial de ejemplo; desde ese día, lo que pasó en la demo.`, M, 68, 8.5, { color: MUTED });

  // Indicadores: 2 filas de 3
  const k = d.kpis;
  const tiles: [string, string, RGB][] = [
    ['Ingresos del año', pesos(k.income), MINT],
    ['Gastos del año', pesos(k.spent), VIOLET],
    ['Balance', pesos(k.balance), new Decimal(k.balance).lt(0) ? RED : MINT],
    ['Tasa de ahorro', percent(k.savingsRate), VIOLET],
    ['Gasto promedio al mes', pesos(k.avgMonthlySpend), VIOLET],
    ['Apartado por el agente', pesos(k.savedByAgent), MINT],
  ];
  const tw = (p.width - 2 * M - 2 * 10) / 3;
  tiles.forEach(([label, value, color], i) => {
    const x = M + (i % 3) * (tw + 10);
    const y = 84 + Math.floor(i / 3) * 62;
    p.rect(x, y, tw, 52, SOFT);
    p.rect(x, y, 3, 52, color);
    p.text(label.toUpperCase(), x + 12, y + 17, 7, { bold: true, color: MUTED });
    p.text(value, x + 12, y + 39, 15, { bold: true });
  });

  // Ingresos y gastos por mes (barras agrupadas)
  let y = 230;
  p.text('Ingresos y gastos por mes', M, y, 11, { bold: true });
  p.rect(p.width - M - 120, y - 7, 7, 7, MINT);
  p.text('Ingreso', p.width - M - 110, y, 7.5, { color: MUTED });
  p.rect(p.width - M - 62, y - 7, 7, 7, VIOLET);
  p.text('Gasto', p.width - M - 52, y, 7.5, { color: MUTED });
  const chartTop = y + 14;
  const chartH = 170;
  const left = M + 46;
  const chartW = p.width - M - left;
  const max = Decimal.max(1, ...d.months.flatMap((m) => [m.income, m.spent]));
  const step = niceStep(max.toNumber());
  const axisMax = Math.ceil(max.toNumber() / step) * step;
  for (let v = 0; v <= axisMax; v += step) {
    const gy = chartTop + chartH - (v / axisMax) * chartH;
    p.line(left, gy, left + chartW, gy, LINE, 0.4);
    p.text(pesosShort(v), left - 5, gy + 2.5, 6.5, { color: MUTED, align: 'right' });
  }
  const slot = chartW / Math.max(1, d.months.length);
  const bw = Math.min(14, slot * 0.32);
  d.months.forEach((m, i) => {
    const cx = left + slot * i + slot / 2;
    const hi = (new Decimal(m.income).toNumber() / axisMax) * chartH;
    const hs = (new Decimal(m.spent).toNumber() / axisMax) * chartH;
    p.rect(cx - bw - 1, chartTop + chartH - hi, bw, hi, MINT);
    p.rect(cx + 1, chartTop + chartH - hs, bw, hs, VIOLET);
    p.text(m.label, cx, chartTop + chartH + 11, 7, { color: MUTED, align: 'center' });
  });

  // Gasto del año por categoría (barras horizontales)
  y = chartTop + chartH + 40;
  p.text('Gasto del año por categoría', M, y, 11, { bold: true });
  const cats = d.categoriesYear.filter((c) => new Decimal(c.total).gt(0));
  const topTotal = cats.length ? new Decimal(cats[0].total).toNumber() : 1;
  const barLeft = M + 90;
  const barMax = p.width - M - barLeft - 110;
  cats.forEach((c, i) => {
    const ry = y + 14 + i * 20;
    p.text(c.label, M, ry + 9, 8.5);
    p.rect(barLeft, ry + 1, Math.max(2, (new Decimal(c.total).toNumber() / topTotal) * barMax), 11, hex(c.color === '#fde68a' ? '#e0b93c' : c.color));
    p.text(pesos(c.total), p.width - M - 42, ry + 9, 8.5, { bold: true, align: 'right' });
    p.text(percent(c.share), p.width - M, ry + 9, 8, { color: MUTED, align: 'right' });
  });

  y = y + 14 + cats.length * 20 + 18;
  const lines = [
    k.topCategory ? `Donde más se fue la plata: ${k.topCategory.label} (${pesos(k.topCategory.total)}).` : 'Todavía no hay gastos este año.',
    `Presupuesto del mes: ${pesos(d.budget)}. Meses en que el gasto lo pasó: ${k.monthsOverBudget} de ${d.months.length}.`,
  ];
  lines.forEach((l, i) => p.text(l, M, y + i * 14, 9, { color: INK }));
}

export { niceStep } from './format';

export function dashboardPdf(d: Dashboard): Buffer {
  const doc = new Doc(d);
  overview(doc);

  const cats = EXPENSE_CATEGORIES.map((c) => c.id);
  // En las tablas un cero va como guion: se lee más rápido dónde sí hubo plata
  const money = (v: string) => (new Decimal(v).isZero() ? '–' : pesos(v));
  const catCols: Column[] = cats.map((c) => ({ label: categoryOf(c).label, width: 57, align: 'right' }));

  doc.table(
    LANDSCAPE,
    'Resumen mensual',
    [{ label: 'Mes', width: 44 }, ...catCols, { label: 'Total gasto', width: 64, align: 'right' }, { label: 'Ingreso', width: 66, align: 'right' }, { label: 'Balance', width: 66, align: 'right' }],
    d.months.map((m) => [`${m.label} ${d.year}`, ...cats.map((c) => money(m.byCategory[c])), money(m.spent), money(m.income), money(m.balance)]),
    ['Total', ...cats.map((c) => money(d.totals.byCategory[c])), money(d.kpis.spent), money(d.kpis.income), money(d.kpis.balance)],
  );

  doc.table(
    LANDSCAPE,
    'Resumen semanal',
    [
      { label: 'Sem.', width: 26 },
      { label: 'Fechas', width: 66 },
      ...cats.map((c) => ({ label: categoryOf(c).label, width: 50, align: 'right' as const })),
      { label: 'Gasto', width: 56, align: 'right' },
      { label: 'Ingreso', width: 56, align: 'right' },
      { label: 'Ahorro', width: 56, align: 'right' },
    ],
    d.weeks.map((w) => [String(w.n), w.label, ...cats.map((c) => money(w.byCategory[c])), money(w.spent), money(w.income), money(w.savings)]),
  );

  const srcs = INCOME_SOURCES.map((s) => s.id);
  const { page, y } = doc.table(
    PORTRAIT,
    'Ingresos por fuente',
    [{ label: 'Mes', width: 80 }, ...srcs.map((s) => ({ label: sourceOf(s).label, width: 110, align: 'right' as const })), { label: 'Ingreso total', width: 113, align: 'right' }],
    d.incomeMonths.map((m) => [`${m.label} ${d.year}`, ...srcs.map((s) => money(m.bySource[s])), money(m.total)]),
    ['Total', ...srcs.map((s) => money(d.totals.bySource[s])), money(d.kpis.income)],
  );
  page.text('Los pagos en dólares se pasan a pesos con la tasa de ese mes.', M, y + 16, 8, { color: MUTED });

  doc.table(
    PORTRAIT,
    'Presupuesto del mes',
    [{ label: 'Mes', width: 110 }, { label: 'Presupuesto', width: 140, align: 'right' }, { label: 'Gasto', width: 136, align: 'right' }, { label: 'Disponible', width: 137, align: 'right' }],
    d.months.map((m) => [`${m.label} ${d.year}`, money(m.budget), money(m.spent), money(m.budgetLeft)]),
  );

  return doc.bytes();
}
