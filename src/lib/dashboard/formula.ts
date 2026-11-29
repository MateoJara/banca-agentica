// Evaluador mínimo de fórmulas de Excel, solo con lo que usa la plantilla Resumen.xlsx: SUM, SUMIFS, EOMONTH,
// WEEKDAY, referencias entre hojas, rangos, fórmulas compartidas y los operadores & + - * /. Sirve para guardar
// el valor ya calculado de cada fórmula (Excel recalcula al abrir, pero los visores y el PDF no calculan).
import { colIndex, fromSerial, refOf, type CellValue, type Sheet, type Workbook } from './workbook';

type Range = { kind: 'range'; sheet: string; c1: number; r1: number; c2: number; r2: number };
type Val = number | string | null | Range;

type Token =
  | { k: 'num'; v: number; text: string }
  | { k: 'str'; v: string; text: string }
  | { k: 'ref'; sheet?: string; a: string; b?: string; text: string }
  | { k: 'fn'; v: string; text: string }
  | { k: 'op'; v: string; text: string };

const REF = /^(?:'((?:[^']|'')+)'!|([A-Za-z_][A-Za-z0-9_.]*)!)?(\$?[A-Z]{1,3}\$?\d+)(?::(\$?[A-Z]{1,3}\$?\d+))?/;

export function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const rest = src.slice(i);
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '"') {
      let j = i + 1;
      let v = '';
      while (j < src.length) {
        if (src[j] === '"' && src[j + 1] === '"') {
          v += '"';
          j += 2;
        } else if (src[j] === '"') break;
        else v += src[j++];
      }
      out.push({ k: 'str', v, text: src.slice(i, j + 1) });
      i = j + 1;
      continue;
    }
    const fn = /^([A-Za-z][A-Za-z0-9.]*)\(/.exec(rest);
    if (fn) {
      out.push({ k: 'fn', v: fn[1].toUpperCase(), text: fn[1] });
      i += fn[1].length;
      continue;
    }
    const ref = REF.exec(rest);
    if (ref) {
      out.push({ k: 'ref', sheet: ref[1]?.replace(/''/g, "'") ?? ref[2], a: ref[3], b: ref[4], text: ref[0] });
      i += ref[0].length;
      continue;
    }
    const num = /^\d+(\.\d+)?/.exec(rest);
    if (num) {
      out.push({ k: 'num', v: Number(num[0]), text: num[0] });
      i += num[0].length;
      continue;
    }
    const op = /^(<=|>=|<>|[-+*/&(),<>=:^])/.exec(rest);
    if (op) {
      out.push({ k: 'op', v: op[1], text: op[1] });
      i += op[1].length;
      continue;
    }
    throw new Error(`No entiendo la fórmula cerca de "${rest.slice(0, 12)}"`);
  }
  return out;
}

/** Desplaza las referencias relativas (sin $) de una fórmula compartida a la celda que la usa. */
export function shiftFormula(src: string, dRow: number, dCol: number): string {
  const shift = (ref: string) => {
    const m = /^(\$?)([A-Z]{1,3})(\$?)(\d+)$/.exec(ref)!;
    const col = m[1] ? m[2] : colLetters(colIndex(m[2]) + dCol);
    const row = m[3] ? m[4] : String(Number(m[4]) + dRow);
    return `${m[1]}${col}${m[3]}${row}`;
  };
  return tokenize(src)
    .map((t) => {
      if (t.k !== 'ref') return t.text;
      const prefix = t.text.slice(0, t.text.length - t.a.length - (t.b ? t.b.length + 1 : 0));
      return `${prefix}${shift(t.a)}${t.b ? `:${shift(t.b)}` : ''}`;
    })
    .join('');
}

const colLetters = (i: number) => refOf(i, 1).replace(/\d+$/, '');

// --- Parser: expresión → árbol ---

type Node =
  | { t: 'lit'; v: number | string }
  | { t: 'ref'; sheet?: string; a: string; b?: string }
  | { t: 'call'; fn: string; args: Node[] }
  | { t: 'bin'; op: string; l: Node; r: Node }
  | { t: 'neg'; e: Node };

function parse(tokens: Token[]): Node {
  let p = 0;
  const peek = () => tokens[p];
  const isOp = (v: string) => peek()?.k === 'op' && (peek() as { v: string }).v === v;
  const expect = (v: string) => {
    if (!isOp(v)) throw new Error(`Se esperaba "${v}"`);
    p++;
  };
  const compare = (): Node => {
    let l = concat();
    while (['=', '<', '>', '<=', '>=', '<>'].some(isOp)) {
      const op = (tokens[p++] as { v: string }).v;
      l = { t: 'bin', op, l, r: concat() };
    }
    return l;
  };
  const concat = (): Node => {
    let l = add();
    while (isOp('&')) {
      p++;
      l = { t: 'bin', op: '&', l, r: add() };
    }
    return l;
  };
  const add = (): Node => {
    let l = mul();
    while (isOp('+') || isOp('-')) {
      const op = (tokens[p++] as { v: string }).v;
      l = { t: 'bin', op, l, r: mul() };
    }
    return l;
  };
  const mul = (): Node => {
    let l = unary();
    while (isOp('*') || isOp('/')) {
      const op = (tokens[p++] as { v: string }).v;
      l = { t: 'bin', op, l, r: unary() };
    }
    return l;
  };
  const unary = (): Node => {
    if (isOp('-')) {
      p++;
      return { t: 'neg', e: unary() };
    }
    if (isOp('+')) {
      p++;
      return unary();
    }
    return primary();
  };
  const primary = (): Node => {
    const tk = tokens[p++];
    if (!tk) throw new Error('La fórmula termina antes de tiempo');
    if (tk.k === 'num' || tk.k === 'str') return { t: 'lit', v: tk.v };
    if (tk.k === 'ref') return { t: 'ref', sheet: tk.sheet, a: tk.a, b: tk.b };
    if (tk.k === 'fn') {
      expect('(');
      const args: Node[] = [];
      if (!isOp(')')) {
        args.push(compare());
        while (isOp(',')) {
          p++;
          args.push(compare());
        }
      }
      expect(')');
      return { t: 'call', fn: tk.v, args };
    }
    if (tk.k === 'op' && tk.v === '(') {
      const e = compare();
      expect(')');
      return e;
    }
    throw new Error(`No esperaba "${tk.text}"`);
  };
  const node = compare();
  if (p < tokens.length) throw new Error(`Sobra "${tokens[p].text}" en la fórmula`);
  return node;
}

// --- Evaluación ---

const num = (v: Val): number => {
  if (v === null) return 0;
  if (typeof v === 'number') return v;
  if (typeof v === 'string') return v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : 0;
  return 0;
};
const str = (v: Val): string => (v === null ? '' : typeof v === 'number' ? String(v) : typeof v === 'string' ? v : '');

/** ¿El valor de una celda cumple un criterio de SUMIFS (">=46023", "=Casa", "<>", ...)? */
export function matchesCriterion(cell: CellValue, criterion: CellValue): boolean {
  const c = criterion === null ? '' : String(criterion);
  const m = /^(>=|<=|<>|>|<|=)?([\s\S]*)$/.exec(c)!;
  const op = m[1] ?? '=';
  const target = m[2];
  const targetNum = target.trim() !== '' && Number.isFinite(Number(target)) ? Number(target) : null;
  if (targetNum !== null) {
    if (typeof cell !== 'number') return op === '<>';
    switch (op) {
      case '>=': return cell >= targetNum;
      case '<=': return cell <= targetNum;
      case '>': return cell > targetNum;
      case '<': return cell < targetNum;
      case '<>': return cell !== targetNum;
      default: return cell === targetNum;
    }
  }
  const text = cell === null ? '' : String(cell);
  const eq = text.toLocaleLowerCase('es') === target.toLocaleLowerCase('es');
  if (op === '<>') return !eq;
  if (op === '=') return eq;
  return false;
}

export class Evaluator {
  private memo = new Map<string, CellValue>();
  private visiting = new Set<string>();
  // por hoja: si → celda principal de la fórmula compartida
  private shared = new Map<string, Map<string, { col: number; row: number; f: string }>>();

  constructor(private readonly book: Workbook) {
    for (const s of book.sheets) {
      const m = new Map<string, { col: number; row: number; f: string }>();
      for (const c of s.formulaCells()) {
        const si = /\bsi="(\d+)"/.exec(c.fAttrs ?? '')?.[1];
        if (si !== undefined && c.f) m.set(si, { col: c.col, row: c.row, f: c.f });
      }
      this.shared.set(s.name, m);
    }
  }

  /** Texto de la fórmula de una celda (las compartidas, desplazadas a su lugar). */
  formulaOf(sheet: Sheet, col: number, row: number): string | null {
    const c = sheet.rows.get(row)?.cells.get(col);
    if (!c || c.fAttrs === undefined) return null;
    if (c.f) return c.f;
    const si = /\bsi="(\d+)"/.exec(c.fAttrs)?.[1];
    const master = si !== undefined ? this.shared.get(sheet.name)?.get(si) : undefined;
    return master ? shiftFormula(master.f, row - master.row, col - master.col) : null;
  }

  /** Valor de una celda, calculando su fórmula si la tiene. */
  value(sheetName: string, col: number, row: number): CellValue {
    const key = `${sheetName}!${col}:${row}`;
    if (this.memo.has(key)) return this.memo.get(key)!;
    const sheet = this.book.sheet(sheetName);
    const f = this.formulaOf(sheet, col, row);
    if (f === null) return sheet.valueAt(col, row);
    if (this.visiting.has(key)) return '#REF!';
    this.visiting.add(key);
    let out: CellValue;
    try {
      const v = this.eval(parse(tokenize(f)), sheetName);
      out = typeof v === 'object' && v !== null ? '#VALUE!' : v;
    } catch {
      out = '#VALUE!';
    }
    this.visiting.delete(key);
    this.memo.set(key, out);
    return out;
  }

  /** Valores de un rango "A2:A13" (de la hoja dada), fila por fila. */
  rangeValues(sheetName: string, range: string): CellValue[] {
    const [a, b = a] = range.replace(/\$/g, '').split(':');
    const ra = parseCell(a);
    const rb = parseCell(b);
    const out: CellValue[] = [];
    for (let r = ra.row; r <= rb.row; r++) for (let c = ra.col; c <= rb.col; c++) out.push(this.value(sheetName, c, r));
    return out;
  }

  /** Calcula todas las fórmulas del libro y guarda su valor en cada celda. */
  evaluateAll(): void {
    for (const s of this.book.sheets) {
      for (const c of s.formulaCells()) s.setCached(c.col, c.row, this.value(s.name, c.col, c.row));
    }
  }

  private eval(n: Node, sheet: string): Val {
    switch (n.t) {
      case 'lit':
        return n.v;
      case 'neg':
        return -num(this.scalar(this.eval(n.e, sheet)));
      case 'ref': {
        const target = n.sheet ?? sheet;
        const a = parseCell(n.a);
        if (!n.b) return this.value(target, a.col, a.row);
        const b = parseCell(n.b);
        return { kind: 'range', sheet: target, c1: Math.min(a.col, b.col), r1: Math.min(a.row, b.row), c2: Math.max(a.col, b.col), r2: Math.max(a.row, b.row) };
      }
      case 'bin': {
        const l = this.scalar(this.eval(n.l, sheet));
        const r = this.scalar(this.eval(n.r, sheet));
        switch (n.op) {
          case '&': return str(l) + str(r);
          case '+': return num(l) + num(r);
          case '-': return num(l) - num(r);
          case '*': return num(l) * num(r);
          case '/': {
            if (num(r) === 0) throw new Error('#DIV/0!');
            return num(l) / num(r);
          }
          default: {
            const cmp = typeof l === 'number' && typeof r === 'number' ? l - r : str(l).localeCompare(str(r), 'es', { sensitivity: 'base' });
            const ok = { '=': cmp === 0, '<>': cmp !== 0, '<': cmp < 0, '>': cmp > 0, '<=': cmp <= 0, '>=': cmp >= 0 }[n.op];
            return ok ? 1 : 0;
          }
        }
      }
      case 'call':
        return this.call(n.fn, n.args.map((a) => this.eval(a, sheet)));
    }
  }

  // Un rango usado donde va un solo valor toma su primera celda
  private scalar(v: Val): number | string | null {
    if (v !== null && typeof v === 'object') return this.value(v.sheet, v.c1, v.r1);
    return v;
  }

  // Los SUMIFS de la plantilla repiten los mismos rangos (Gastos!$D$1:$D1008...): se leen una sola vez
  private rangeMemo = new Map<string, CellValue[]>();

  private cells(r: Range): CellValue[] {
    const key = `${r.sheet}!${r.c1}:${r.r1}:${r.c2}:${r.r2}`;
    const hit = this.rangeMemo.get(key);
    if (hit) return hit;
    const out: CellValue[] = [];
    for (let row = r.r1; row <= r.r2; row++) for (let col = r.c1; col <= r.c2; col++) out.push(this.value(r.sheet, col, row));
    this.rangeMemo.set(key, out);
    return out;
  }

  private call(fn: string, args: Val[]): Val {
    switch (fn) {
      case 'SUM': {
        let total = 0;
        for (const a of args) {
          if (a !== null && typeof a === 'object') for (const v of this.cells(a)) total += typeof v === 'number' ? v : 0;
          else total += num(a);
        }
        return total;
      }
      case 'SUMIFS': {
        const [sumRange, ...pairs] = args;
        if (!sumRange || typeof sumRange !== 'object' || pairs.length % 2 !== 0) throw new Error('SUMIFS mal armado');
        const values = this.cells(sumRange);
        const criteria: { cells: CellValue[]; crit: CellValue }[] = [];
        for (let i = 0; i < pairs.length; i += 2) {
          const range = pairs[i];
          if (!range || typeof range !== 'object') throw new Error('SUMIFS mal armado');
          criteria.push({ cells: this.cells(range), crit: this.scalar(pairs[i + 1]) });
        }
        let total = 0;
        values.forEach((v, i) => {
          if (typeof v === 'number' && criteria.every((c) => matchesCriterion(c.cells[i] ?? null, c.crit))) total += v;
        });
        return total;
      }
      case 'EOMONTH': {
        const d = fromSerial(num(this.scalar(args[0])));
        const months = Math.trunc(num(this.scalar(args[1] ?? 0)));
        const last = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months + 1, 0);
        return Math.round((last - Date.UTC(1899, 11, 30)) / 86_400_000);
      }
      case 'WEEKDAY': {
        const d = fromSerial(num(this.scalar(args[0]))).getUTCDay(); // 0 = domingo
        const type = args[1] === undefined ? 1 : num(this.scalar(args[1]));
        if (type === 2) return ((d + 6) % 7) + 1; // lunes = 1
        if (type === 3) return (d + 6) % 7; // lunes = 0
        return d + 1; // domingo = 1
      }
      default:
        throw new Error(`Función no soportada: ${fn}`);
    }
  }
}

function parseCell(ref: string): { col: number; row: number } {
  const m = /^\$?([A-Z]{1,3})\$?(\d+)$/.exec(ref)!;
  return { col: colIndex(m[1]), row: Number(m[2]) };
}
