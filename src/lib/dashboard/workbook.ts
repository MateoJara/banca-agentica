// Libro de Excel (.xlsx) mínimo, sin librerías, para llenar la plantilla Resumen.xlsx: lee las hojas, cambia
// celdas y vuelve a armar el archivo tocando solo <sheetData>. Estilos, gráficas, tablas, formatos
// condicionales y fórmulas de la plantilla se quedan tal cual.
import { unzip } from './unzip';
import { zip } from './zip';

export type CellValue = number | string | null;

export type Cell = {
  col: number; // 0 = A
  row: number; // 1 = fila 1
  s?: string; // estilo
  t?: string; // tipo: s (texto compartido), str, inlineStr, b, e
  f?: string; // texto de la fórmula (vacío en las compartidas que no son la principal)
  fAttrs?: string; // atributos de <f> (t="shared" si="1" ref="N2:N13")
  v?: string; // valor guardado
  extra?: string; // otros atributos de <c> que se conservan
};

type Row = { r: number; attrs: string; cells: Map<number, Cell>; touched: boolean };

const unesc = (s: string) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function attrs(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of s.matchAll(/([\w:]+)="([^"]*)"/g)) out[m[1]] = m[2];
  return out;
}

export function colIndex(letters: string): number {
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

export function colName(i: number): string {
  let n = i + 1;
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** "B12" → { col: 1, row: 12 } (ignora los $) */
export function parseRef(ref: string): { col: number; row: number } {
  const m = /^\$?([A-Z]{1,3})\$?(\d+)$/.exec(ref);
  if (!m) throw new Error(`Referencia no válida: ${ref}`);
  return { col: colIndex(m[1]), row: Number(m[2]) };
}

export const refOf = (col: number, row: number) => `${colName(col)}${row}`;

export class Sheet {
  rows = new Map<number, Row>();
  private touched = false;

  constructor(
    readonly name: string,
    readonly path: string,
    private xml: string,
    private readonly book: Workbook,
  ) {
    const data = /<sheetData\/>|<sheetData>([\s\S]*?)<\/sheetData>/.exec(xml);
    for (const rm of (data?.[1] ?? '').matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const ra = attrs(rm[1]);
      const r = Number(ra.r);
      const row: Row = { r, attrs: rm[1].replace(/\s*\br="[^"]*"/, ''), cells: new Map(), touched: false };
      for (const cm of (rm[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ca = attrs(cm[1]);
        const { col } = parseRef(ca.r);
        const cell: Cell = { col, row: r };
        if (ca.s) cell.s = ca.s;
        if (ca.t) cell.t = ca.t;
        const extra = cm[1].replace(/\s*\b(r|s|t)="[^"]*"/g, '').trim();
        if (extra) cell.extra = extra;
        const inner = cm[2] ?? '';
        const f = /<f\b([^>]*?)(?:\/>|>([\s\S]*?)<\/f>)/.exec(inner);
        if (f) {
          cell.f = unesc(f[2] ?? '');
          cell.fAttrs = f[1];
        }
        const v = /<v>([\s\S]*?)<\/v>/.exec(inner);
        if (v) cell.v = unesc(v[1]);
        const is = /<is>([\s\S]*?)<\/is>/.exec(inner);
        if (is) cell.v = [...is[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => unesc(t[1])).join('');
        row.cells.set(col, cell);
      }
      this.rows.set(r, row);
    }
  }

  cell(ref: string): Cell | undefined {
    const { col, row } = parseRef(ref);
    return this.rows.get(row)?.cells.get(col);
  }

  /** Valor guardado de una celda: número, texto o null si está vacía. */
  value(ref: string): CellValue {
    return this.valueAt(...(Object.values(parseRef(ref)) as [number, number]));
  }

  valueAt(col: number, row: number): CellValue {
    const c = this.rows.get(row)?.cells.get(col);
    if (!c || c.v === undefined) return null;
    if (c.t === 's') return this.book.sharedStrings[Number(c.v)] ?? '';
    if (c.t === 'str' || c.t === 'inlineStr' || c.t === 'e') return c.v;
    if (c.t === 'b') return c.v === '1' ? 1 : 0;
    const n = Number(c.v);
    return Number.isFinite(n) ? n : c.v;
  }

  private rowFor(r: number): Row {
    let row = this.rows.get(r);
    if (!row) {
      row = { r, attrs: '', cells: new Map(), touched: true };
      this.rows.set(r, row);
    }
    row.touched = true;
    this.touched = true;
    return row;
  }

  /** Escribe un dato (no fórmula). El estilo de la celda se conserva salvo que se pida otro. */
  set(ref: string, value: CellValue, style?: string): void {
    const { col, row } = parseRef(ref);
    const r = this.rowFor(row);
    const prev = r.cells.get(col);
    const cell: Cell = { col, row, s: style ?? prev?.s, extra: prev?.extra };
    if (value === null || value === '') {
      // vacía, pero con su estilo
    } else if (typeof value === 'number') {
      cell.v = String(value);
    } else {
      cell.t = 'inlineStr';
      cell.v = value;
    }
    r.cells.set(col, cell);
  }

  /** Guarda el valor ya calculado de una fórmula (la fórmula no cambia). */
  setCached(col: number, row: number, value: CellValue): void {
    const r = this.rowFor(row);
    const c = r.cells.get(col);
    if (!c) return;
    if (typeof value === 'number') {
      delete c.t;
      c.v = String(Number.isInteger(value) ? value : Number(value.toPrecision(15)));
    } else if (value === null) {
      delete c.t;
      c.v = '0';
    } else {
      c.t = value.startsWith('#') ? 'e' : 'str';
      c.v = value;
    }
  }

  /** Todas las celdas con fórmula, en orden de filas. */
  formulaCells(): Cell[] {
    const out: Cell[] = [];
    for (const r of [...this.rows.values()].sort((a, b) => a.r - b.r)) {
      for (const c of r.cells.values()) if (c.fAttrs !== undefined) out.push(c);
    }
    return out;
  }

  /** Cambia algo fuera de <sheetData> (por ejemplo el rango de un filtro). */
  replaceXml(from: string | RegExp, to: string): void {
    this.xml = this.xml.replace(from, to);
    this.touched = true;
  }

  get changed(): boolean {
    return this.touched;
  }

  toXml(): string {
    const rows = [...this.rows.values()]
      .sort((a, b) => a.r - b.r)
      .map((row) => {
        // Si se agregaron celdas, el atributo spans (pista de columnas) puede quedar mal: se quita
        const rowAttrs = row.touched ? row.attrs.replace(/\s*\bspans="[^"]*"/, '') : row.attrs;
        const cells = [...row.cells.values()]
          .sort((a, b) => a.col - b.col)
          .map((c) => cellXml(c))
          .join('');
        return cells ? `<row r="${row.r}"${rowAttrs}>${cells}</row>` : `<row r="${row.r}"${rowAttrs}/>`;
      })
      .join('');
    return this.xml.replace(/<sheetData\/>|<sheetData>[\s\S]*?<\/sheetData>/, `<sheetData>${rows}</sheetData>`);
  }
}

function cellXml(c: Cell): string {
  const head = `<c r="${refOf(c.col, c.row)}"${c.s ? ` s="${c.s}"` : ''}${c.t ? ` t="${c.t}"` : ''}${c.extra ? ` ${c.extra}` : ''}`;
  let inner = '';
  if (c.fAttrs !== undefined) inner += c.f ? `<f${c.fAttrs}>${esc(c.f)}</f>` : `<f${c.fAttrs}/>`;
  if (c.v !== undefined) {
    inner += c.t === 'inlineStr' ? `<is><t xml:space="preserve">${esc(c.v)}</t></is>` : `<v>${esc(c.v)}</v>`;
  }
  return inner ? `${head}>${inner}</c>` : `${head}/>`;
}

export class Workbook {
  readonly files = new Map<string, Buffer>();
  readonly order: string[] = [];
  readonly sheets: Sheet[] = [];
  readonly sharedStrings: string[] = [];
  /** estilo (índice de cellXfs) → numFmtId */
  readonly styleFormat: number[] = [];
  /** numFmtId → código del formato */
  readonly formats = new Map<number, string>();

  constructor(buf: Buffer) {
    for (const f of unzip(buf)) {
      this.files.set(f.name, f.data);
      this.order.push(f.name);
    }
    const ss = this.text('xl/sharedStrings.xml');
    if (ss) {
      for (const si of ss.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
        this.sharedStrings.push([...si[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => unesc(t[1])).join(''));
      }
    }
    const styles = this.text('xl/styles.xml') ?? '';
    for (const m of styles.matchAll(/<numFmt\b[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)) this.formats.set(Number(m[1]), unesc(m[2]));
    const xfs = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)?.[1] ?? '';
    for (const m of xfs.matchAll(/<xf\b([^>]*?)(?:\/>|>)/g)) this.styleFormat.push(Number(attrs(m[1]).numFmtId ?? 0));

    const wb = this.text('xl/workbook.xml') ?? '';
    const rels = this.text('xl/_rels/workbook.xml.rels') ?? '';
    const target = new Map([...rels.matchAll(/<Relationship\b([^>]*)\/?>/g)].map((m) => [attrs(m[1]).Id, attrs(m[1]).Target]));
    for (const m of wb.matchAll(/<sheet\b([^>]*)\/>/g)) {
      const a = attrs(m[1]);
      const t = target.get(a['r:id']) ?? '';
      const path = t.startsWith('/') ? t.slice(1) : `xl/${t}`;
      this.sheets.push(new Sheet(unesc(a.name), path, this.text(path) ?? '', this));
    }
  }

  text(name: string): string | undefined {
    return this.files.get(name)?.toString('utf8');
  }

  setText(name: string, value: string): void {
    if (!this.files.has(name)) this.order.push(name);
    this.files.set(name, Buffer.from(value, 'utf8'));
  }

  sheet(name: string): Sheet {
    const s = this.sheets.find((x) => x.name === name);
    if (!s) throw new Error(`La plantilla no tiene la hoja ${name}`);
    return s;
  }

  /** Código de formato de una celda según su estilo ("mmmm yyyy", "General"...). */
  formatOf(cell: Cell | undefined): { id: number; code: string } {
    const id = cell?.s ? (this.styleFormat[Number(cell.s)] ?? 0) : 0;
    return { id, code: this.formats.get(id) ?? BUILTIN_FORMATS[id] ?? 'General' };
  }

  toBuffer(): Buffer {
    for (const s of this.sheets) if (s.changed) this.setText(s.path, s.toXml());
    return zip(this.order.map((name) => ({ name, data: this.files.get(name)! })));
  }
}

// Formatos que Excel trae de fábrica y que la plantilla usa sin declararlos
const BUILTIN_FORMATS: Record<number, string> = { 0: 'General', 14: 'm/d/yyyy', 22: 'm/d/yyyy h:mm' };

// --- Fechas de Excel (número de días desde el 30 dic 1899) ---

const EPOCH = Date.UTC(1899, 11, 30);
const DAY = 86_400_000;

/** "2026-03-05" (+ hora opcional "08:30") → número de serie de Excel */
export function toSerial(day: string, time = '00:00'): number {
  const [y, m, d] = day.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return (Date.UTC(y, m - 1, d) - EPOCH) / DAY + (hh * 60 + mm) / 1440;
}

export function fromSerial(serial: number): Date {
  return new Date(EPOCH + Math.round(serial * DAY));
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MES3 = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const groupThousands = (s: string) => s.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** Texto de una celda como se vería en Excel en español: fechas en español y pesos con puntos de miles. */
export function displayValue(value: CellValue, format: { id: number; code: string }): string {
  if (value === null) return '';
  if (typeof value === 'string') return value;
  // Sin lo que va entre comillas ni lo escapado: "mmmm\" \"yyyy" → "mmmmyyyy"
  const bare = format.code.replace(/"[^"]*"/g, '').replace(/\\./g, '').toLowerCase();
  const isMoney = format.code.includes('$') || bare.includes('#,##0');
  const isDate = !isMoney && (format.id === 14 || format.id === 22 || /y|d|mmm/.test(bare));
  if (isDate) {
    const d = fromSerial(value);
    const day = d.getUTCDate();
    const mon = d.getUTCMonth();
    const year = d.getUTCFullYear();
    if (bare.startsWith('mmmm')) return bare.includes('y') ? `${MESES[mon]} ${year}` : MESES[mon];
    if (bare.includes('mmm')) return `${day}-${MES3[mon]}-${year}`;
    const date = `${day}/${mon + 1}/${year}`;
    if (!bare.includes('h')) return date;
    return `${date} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  }
  if (isMoney) {
    const r = Math.round(value);
    if (r === 0) return '$ -';
    return `${r < 0 ? '-' : ''}$ ${groupThousands(String(Math.abs(r)))}`;
  }
  if (bare.includes('%')) return `${(value * 100).toFixed(1).replace('.', ',')}%`;
  if (Number.isInteger(value)) return String(value);
  return String(Number(value.toFixed(2))).replace('.', ',');
}
