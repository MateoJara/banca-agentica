// Convierte el Excel del resumen (la plantilla ya llena y calculada) a PDF con todas sus hojas: cada hoja
// como tabla con los colores, negritas y formatos de sus celdas, y debajo sus gráficas, dibujadas a partir
// de las gráficas del mismo Excel (barras apiladas y donas). Sin librerías.
import type { Evaluator } from './formula';
import { niceStep } from './format';
import { hex, INK, Page, pdfFromPages, textWidth, type RGB } from './pdf';
import { chartValues } from './template-fill';
import { displayValue, type Workbook, type Sheet } from './workbook';

const PORTRAIT = [595.28, 841.89] as const;
const LANDSCAPE = [841.89, 595.28] as const;
const M = 32; // margen
const GRID = hex('#d9d9e3');
const MUTED = hex('#6b6b6b');
const VIOLET = hex('#5818d7');
const PALETTE = ['#8b5cf6', '#3ddc97', '#22d3ee', '#f472b6', '#f5a524', '#ff6b6b', '#60a5fa', '#fb923c', '#34d399', '#fde68a', '#a98bff', '#9ca3af'];

type Look = { fill?: RGB; bold: boolean; center: boolean };

/** Colores de fondo, negrita y alineación de cada estilo de celda (de xl/styles.xml). */
export function cellLooks(book: Workbook): Look[] {
  const styles = book.text('xl/styles.xml') ?? '';
  const fills = [...(/<fills[^>]*>([\s\S]*?)<\/fills>/.exec(styles)?.[1] ?? '').matchAll(/<fill>([\s\S]*?)<\/fill>|<fill\/>/g)].map((m) => {
    const solid = /patternType="solid"/.test(m[1] ?? '');
    const rgb = /<fgColor rgb="(?:FF)?([0-9A-Fa-f]{6})"/.exec(m[1] ?? '')?.[1];
    return solid && rgb ? hex(`#${rgb}`) : undefined;
  });
  const fonts = [...(/<fonts[^>]*>([\s\S]*?)<\/fonts>/.exec(styles)?.[1] ?? '').matchAll(/<font>([\s\S]*?)<\/font>|<font\/>/g)].map((m) => /<b\/>|<b val="1"\/>/.test(m[1] ?? ''));
  const xfs = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)?.[1] ?? '';
  return [...xfs.matchAll(/<xf\b([^>]*?)(\/>|>([\s\S]*?)<\/xf>)/g)].map((m) => {
    const fill = fills[Number(/fillId="(\d+)"/.exec(m[1])?.[1] ?? 0)];
    const bold = fonts[Number(/fontId="(\d+)"/.exec(m[1])?.[1] ?? 0)] ?? false;
    const center = /horizontal="center"/.test(m[3] ?? '');
    return { fill, bold, center };
  });
}

type GridCell = { text: string; num: boolean; look: Look };
type Grid = { rows: (GridCell[] | null)[]; cols: number };

/** Lo que se ve en una hoja: filas con algo escrito (una fila vacía donde la hoja deja espacio). */
export function sheetGrid(book: Workbook, ev: Evaluator, sheet: Sheet, looks: Look[]): Grid {
  const rowNums = [...sheet.rows.keys()].sort((a, b) => a - b);
  const filled: { r: number; cells: Map<number, GridCell> }[] = [];
  let maxCol = 0;
  for (const r of rowNums) {
    const cells = new Map<number, GridCell>();
    for (const c of sheet.rows.get(r)!.cells.values()) {
      const v = c.fAttrs !== undefined ? ev.value(sheet.name, c.col, r) : sheet.valueAt(c.col, r);
      const text = displayValue(v, book.formatOf(c)).trim();
      if (!text) continue;
      cells.set(c.col, { text, num: typeof v === 'number', look: looks[Number(c.s ?? 0)] ?? { bold: false, center: false } });
      maxCol = Math.max(maxCol, c.col);
    }
    if (cells.size) filled.push({ r, cells });
  }
  const rows: (GridCell[] | null)[] = [];
  filled.forEach((f, i) => {
    if (i > 0 && f.r - filled[i - 1].r > 1) rows.push(null); // espacio, como en la hoja
    rows.push(Array.from({ length: maxCol + 1 }, (_, c) => f.cells.get(c) ?? { text: '', num: false, look: { bold: false, center: false } }));
  });
  return { rows, cols: maxCol + 1 };
}

type Chart = {
  title: string;
  kind: 'bar' | 'doughnut';
  horizontal: boolean;
  reversed: boolean;
  categories: string[];
  series: { name: string; color: RGB; values: number[] }[];
  pointColors: (RGB | undefined)[];
};

/** Gráficas de una hoja, leídas del Excel: hoja → dibujo → gráficas. */
export function sheetCharts(book: Workbook, ev: Evaluator, sheet: Sheet): Chart[] {
  const rels = book.text(sheet.path.replace(/worksheets\/(sheet\d+\.xml)$/, 'worksheets/_rels/$1.rels')) ?? '';
  const drawing = /Target="\.\.\/drawings\/(drawing\d+\.xml)"/.exec(rels)?.[1];
  if (!drawing) return [];
  const dRels = book.text(`xl/drawings/_rels/${drawing}.rels`) ?? '';
  const charts = [...dRels.matchAll(/Target="\.\.\/charts\/(chart\d+\.xml)"/g)].map((m) => m[1]);
  return charts.flatMap((c) => {
    const xml = book.text(`xl/charts/${c}`);
    return xml ? [readChart(book, ev, xml)] : [];
  });
}

const firstF = (xml: string, tag: string) => new RegExp(`<c:${tag}>[\\s\\S]*?<c:f>([^<]*)</c:f>`).exec(xml)?.[1]?.replace(/&apos;/g, "'");
const colorIn = (xml: string) => {
  const rgb = /<a:solidFill><a:srgbClr val="([0-9A-Fa-f]{6})"/.exec(xml)?.[1];
  return rgb ? hex(`#${rgb}`) : undefined;
};

function readChart(book: Workbook, ev: Evaluator, xml: string): Chart {
  const kind = /<c:doughnutChart>|<c:pieChart>/.test(xml) ? 'doughnut' : 'bar';
  const title = [...(/<c:title>([\s\S]*?)<\/c:title>/.exec(xml)?.[1] ?? '').matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(' ').trim();
  const series: Chart['series'] = [];
  let categories: string[] = [];
  let pointColors: (RGB | undefined)[] = [];
  [...xml.matchAll(/<c:ser>([\s\S]*?)<\/c:ser>/g)].forEach((m, i) => {
    const ser = m[1];
    const nameRef = firstF(ser, 'tx');
    const catRef = firstF(ser, 'cat');
    const valRef = firstF(ser, 'val');
    const values = valRef ? (chartValues(book, ev, valRef, 'num') as number[]) : [];
    if (catRef && !categories.length) categories = chartValues(book, ev, catRef, 'str').map(String);
    const name = nameRef ? String(chartValues(book, ev, nameRef, 'str')[0] ?? '') : '';
    const head = ser.split(/<c:(?:cat|val|dPt)>/)[0];
    series.push({ name, color: colorIn(head) ?? hex(PALETTE[i % PALETTE.length]), values });
    if (kind === 'doughnut') {
      pointColors = categories.map((_, k) => {
        const dpt = new RegExp(`<c:dPt><c:idx val="${k}"/>([\\s\\S]*?)</c:dPt>`).exec(ser)?.[1];
        return dpt ? colorIn(dpt) : undefined;
      });
    }
  });
  return {
    title,
    kind,
    horizontal: /<c:barDir val="bar"\/>/.test(xml),
    reversed: /<c:catAx>[\s\S]*?<c:orientation val="maxMin"\/>/.test(xml),
    categories,
    series,
    pointColors,
  };
}

const short = (v: number) => {
  const a = Math.abs(v);
  const s = v < 0 ? '-' : '';
  if (a >= 1_000_000) return `${s}$${(a / 1_000_000).toFixed(1).replace('.', ',').replace(',0', '')} M`;
  if (a >= 1_000) return `${s}$${Math.round(a / 1_000)} mil`;
  return `${s}$${Math.round(a)}`;
};

function fit(text: string, width: number, size: number, bold: boolean): string {
  if (textWidth(text, size, bold) <= width) return text;
  let t = text;
  while (t.length > 1 && textWidth(`${t}…`, size, bold) > width) t = t.slice(0, -1);
  return `${t}…`;
}

class Renderer {
  pages: Page[] = [];
  page!: Page;
  y = 0;

  constructor(
    private readonly bookTitle: string,
    private readonly sheetCount: number,
  ) {}

  newPage(size: readonly [number, number], title: string, index: number) {
    this.page = new Page(size[0], size[1]);
    this.pages.push(this.page);
    const p = this.page;
    p.rect(0, 0, p.width, 5, VIOLET);
    p.text(this.bookTitle, M, 22, 7.5, { color: MUTED });
    p.text(`Hoja ${index + 1} de ${this.sheetCount}`, p.width - M, 22, 7.5, { color: MUTED, align: 'right' });
    p.text(title, M, 44, 14, { bold: true });
    this.y = 58;
  }

  table(grid: Grid, size: readonly [number, number], title: string, index: number) {
    const usable = (w: number) => w - 2 * M;
    let font = 7.5;
    const natural = Array.from({ length: grid.cols }, (_, c) =>
      Math.max(22, ...grid.rows.map((r) => (r ? textWidth(r[c].text, font, r[c].look.bold) + 8 : 0))),
    );
    const total = natural.reduce((a, b) => a + b, 0);
    const scale = Math.min(1, usable(size[0]) / total);
    font = Math.max(5, font * Math.max(scale, 0.72));
    // Las columnas de texto largo (descripciones) se recortan para que la hoja quepa a lo ancho
    let widths = natural.map((w) => w * (font / 7.5));
    const sum = widths.reduce((a, b) => a + b, 0);
    if (sum > usable(size[0])) widths = widths.map((w) => (w * usable(size[0])) / sum);
    const rowH = font * 1.75;
    const header = grid.rows[0];
    const drawRow = (row: GridCell[]) => {
      const p = this.page;
      let x = M;
      row.forEach((cell, c) => {
        const w = widths[c];
        if (cell.look.fill) p.rect(x, this.y, w, rowH, cell.look.fill);
        p.line(x, this.y + rowH, x + w, this.y + rowH, GRID, 0.4);
        if (cell.text) {
          const t = fit(cell.text, w - 6, font, cell.look.bold);
          const align = cell.num ? 'right' : cell.look.center ? 'center' : 'left';
          const tx = align === 'right' ? x + w - 3 : align === 'center' ? x + w / 2 : x + 3;
          p.text(t, tx, this.y + rowH * 0.68, font, { bold: cell.look.bold, color: cell.num && cell.text.startsWith('-') ? hex('#c62828') : INK, align });
        }
        x += w;
      });
      this.y += rowH;
    };
    grid.rows.forEach((row, i) => {
      if (this.y + rowH > this.page.height - M) {
        this.newPage(size, `${title} (continúa)`, index);
        if (header && i > 0) drawRow(header);
      }
      if (row) drawRow(row);
      else this.y += rowH * 0.6;
    });
    if (grid.rows.length <= 1) {
      this.page.text('Sin movimientos en esta hoja.', M, this.y + 14, 8, { color: MUTED });
      this.y += 20;
    }
  }

  chart(ch: Chart, size: readonly [number, number], title: string, index: number) {
    const width = size[0] - 2 * M;
    const visible = ch.series.filter((s) => s.name || s.values.some((v) => v !== 0));
    const rows = ch.kind === 'bar' ? ch.categories.length : 0;
    const height = ch.kind === 'doughnut' ? 210 : Math.min(size[1] - 2 * M - 40, Math.max(170, rows * (ch.horizontal ? 9.5 : 0) + 90));
    if (this.y + height + 20 > this.page.height - M) this.newPage(size, `${title}: gráficas`, index);
    const p = this.page;
    const top = this.y + 14;
    p.text(ch.title || visible[0]?.name || 'Gráfica', M, top, 10, { bold: true });
    if (ch.kind === 'doughnut') this.doughnut(p, ch, M, top + 10, width, height - 20);
    else this.bars(p, ch, visible, M, top + 10, width, height - 20);
    this.y = top + height;
  }

  private legend(p: Page, items: { name: string; color: RGB }[], x: number, y: number, width: number): number {
    let cx = x;
    let cy = y;
    for (const it of items) {
      const w = textWidth(it.name, 7) + 18;
      if (cx + w > x + width) {
        cx = x;
        cy += 11;
      }
      p.rect(cx, cy - 6, 7, 7, it.color);
      p.text(it.name, cx + 10, cy, 7, { color: MUTED });
      cx += w;
    }
    return cy + 8;
  }

  private bars(p: Page, ch: Chart, series: Chart['series'], x: number, y: number, w: number, h: number) {
    const n = ch.categories.length;
    const pos = ch.categories.map((_, i) => series.reduce((a, s) => a + Math.max(0, s.values[i] ?? 0), 0));
    const neg = ch.categories.map((_, i) => series.reduce((a, s) => a + Math.min(0, s.values[i] ?? 0), 0));
    const max = Math.max(1, ...pos);
    const min = Math.min(0, ...neg);
    const step = niceStep(Math.max(max, -min));
    const hi = Math.ceil(max / step) * step;
    const lo = Math.floor(min / step) * step;
    const legendH = Math.ceil(series.length / 6) * 11 + 6;
    const order = ch.categories.map((_, i) => i);
    if (ch.horizontal && !ch.reversed) order.reverse(); // Excel dibuja la primera categoría abajo
    if (ch.horizontal) {
      const labelW = Math.min(110, Math.max(...ch.categories.map((c) => textWidth(c, 6.5))) + 6);
      const px = x + labelW;
      const pw = w - labelW - 10;
      const ph = h - legendH - 14;
      const scaleX = (v: number) => px + ((v - lo) / (hi - lo)) * pw;
      for (let v = lo; v <= hi + step / 2; v += step) {
        p.line(scaleX(v), y, scaleX(v), y + ph, GRID, 0.4);
        p.text(short(v), scaleX(v), y + ph + 9, 6, { color: MUTED, align: 'center' });
      }
      const band = ph / Math.max(1, n);
      order.forEach((i, k) => {
        const by = y + k * band;
        p.text(fit(ch.categories[i], labelW - 6, 6.5, false), px - 4, by + band * 0.68, 6.5, { color: MUTED, align: 'right' });
        let right = 0;
        let left = 0;
        for (const s of series) {
          const v = s.values[i] ?? 0;
          if (!v) continue;
          const from = v > 0 ? right : left + v;
          const to = v > 0 ? right + v : left;
          p.rect(scaleX(from), by + band * 0.15, Math.max(0.5, scaleX(to) - scaleX(from)), band * 0.7, s.color);
          if (v > 0) right += v;
          else left += v;
        }
      });
      this.legend(p, series, x, y + ph + 22, w);
    } else {
      const ph = h - legendH - 14;
      const px = x + 40;
      const pw = w - 40;
      const scaleY = (v: number) => y + ph - ((v - lo) / (hi - lo)) * ph;
      for (let v = lo; v <= hi + step / 2; v += step) {
        p.line(px, scaleY(v), px + pw, scaleY(v), GRID, 0.4);
        p.text(short(v), px - 4, scaleY(v) + 2, 6, { color: MUTED, align: 'right' });
      }
      const band = pw / Math.max(1, n);
      ch.categories.forEach((c, i) => {
        const bx = px + i * band;
        let up = 0;
        let down = 0;
        for (const s of series) {
          const v = s.values[i] ?? 0;
          if (!v) continue;
          const from = v > 0 ? up : down + v;
          const to = v > 0 ? up + v : down;
          p.rect(bx + band * 0.15, scaleY(to), band * 0.7, Math.max(0.5, scaleY(from) - scaleY(to)), s.color);
          if (v > 0) up += v;
          else down += v;
        }
        p.text(fit(c, band, 6, false), bx + band / 2, y + ph + 9, 6, { color: MUTED, align: 'center' });
      });
      this.legend(p, series, x, y + ph + 22, w);
    }
  }

  private doughnut(p: Page, ch: Chart, x: number, y: number, w: number, h: number) {
    const values = ch.series[0]?.values ?? [];
    const total = values.reduce((a, v) => a + Math.max(0, v), 0);
    const r = Math.min(h / 2 - 4, 85);
    const cx = x + r + 10;
    const cy = y + h / 2;
    const colors = ch.categories.map((_, i) => ch.pointColors[i] ?? hex(PALETTE[i % PALETTE.length]));
    if (total <= 0) {
      p.ring(cx, cy, r * 0.5, r, 0, Math.PI * 2 - 0.0001, GRID);
      p.text('Sin datos', cx, cy + 3, 8, { color: MUTED, align: 'center' });
    } else {
      let a = 0;
      values.forEach((v, i) => {
        if (v <= 0) return;
        const da = (v / total) * Math.PI * 2;
        p.ring(cx, cy, r * 0.5, r, a, a + da, colors[i]);
        a += da;
      });
    }
    // Leyenda a la derecha con el porcentaje
    let ly = y + 12;
    ch.categories.forEach((c, i) => {
      if (!c) return;
      const v = Math.max(0, values[i] ?? 0);
      p.rect(cx + r + 30, ly - 6, 7, 7, colors[i]);
      p.text(c, cx + r + 42, ly, 7.5, { color: INK });
      const pct = total > 0 ? `${((v / total) * 100).toFixed(1).replace('.', ',')}%` : '0%';
      p.text(`${short(v)}  ·  ${pct}`, Math.min(x + w, cx + r + 320), ly, 7.5, { color: MUTED, align: 'right' });
      ly += 12;
    });
  }
}

/** PDF con todas las hojas del libro, en su orden. */
export function workbookPdf(book: Workbook, ev: Evaluator, title: string): Buffer {
  const looks = cellLooks(book);
  const r = new Renderer(title, book.sheets.length);
  book.sheets.forEach((sheet, i) => {
    const grid = sheetGrid(book, ev, sheet, looks);
    const natural = grid.cols * 70;
    const size = natural > PORTRAIT[0] - 2 * M ? LANDSCAPE : PORTRAIT;
    r.newPage(size, sheet.name, i);
    r.table(grid, size, sheet.name, i);
    const charts = sheetCharts(book, ev, sheet);
    // Las donas sin color propio por punto usan el color de esa categoría en las barras de la misma hoja
    const byName = new Map(charts.filter((c) => c.kind === 'bar').flatMap((c) => c.series.map((s) => [s.name, s.color] as const)));
    for (const ch of charts) {
      if (ch.kind === 'doughnut') ch.pointColors = ch.categories.map((c, k) => ch.pointColors[k] ?? byName.get(c));
      r.chart(ch, size, sheet.name, i);
    }
  });
  return pdfFromPages(r.pages, title);
}

