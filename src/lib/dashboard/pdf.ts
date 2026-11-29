// Piezas para escribir PDF sin librerías: PDF 1.4 con las fuentes estándar Helvetica (WinAnsi), texto,
// rectángulos y líneas. Lo usa la conversión del Excel del resumen a PDF (workbook-pdf.ts).
import { deflateSync } from 'node:zlib';

export type RGB = [number, number, number];
export const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;
export const INK = hex('#141414');
export const WHITE: RGB = [1, 1, 1];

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
export const pdfString = (s: string) => `<${winAnsi(s).map((b) => b.toString(16).padStart(2, '0')).join('')}>`;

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

export class Page {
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
  /** Sector de anillo (dona) entre dos ángulos en radianes, 0 = arriba y en el sentido del reloj. */
  ring(cx: number, cy: number, r1: number, r2: number, a0: number, a1: number, c: RGB) {
    const steps = Math.max(2, Math.ceil(((a1 - a0) / (Math.PI * 2)) * 72));
    const pt = (r: number, a: number) => `${(cx + r * Math.sin(a)).toFixed(2)} ${(this.height - (cy - r * Math.cos(a))).toFixed(2)}`;
    const path: string[] = [`${pt(r2, a0)} m`];
    for (let i = 1; i <= steps; i++) path.push(`${pt(r2, a0 + ((a1 - a0) * i) / steps)} l`);
    for (let i = steps; i >= 0; i--) path.push(`${pt(r1, a0 + ((a1 - a0) * i) / steps)} l`);
    this.fill(c);
    this.ops.push(`${path.join(' ')} h f`);
  }
  text(s: string, x: number, y: number, size: number, opts: { bold?: boolean; color?: RGB; align?: 'left' | 'right' | 'center' } = {}) {
    const w = textWidth(s, size, opts.bold);
    const tx = opts.align === 'right' ? x - w : opts.align === 'center' ? x - w / 2 : x;
    this.fill(opts.color ?? INK);
    this.ops.push(`BT /${opts.bold ? 'F2' : 'F1'} ${size} Tf ${tx.toFixed(2)} ${(this.height - y).toFixed(2)} Td ${pdfString(s)} Tj ET`);
  }
}

export function pdfFromPages(pages: readonly Page[], title: string): Buffer {
  const objs: (string | Buffer)[] = [];
  const add = (o: string | Buffer) => objs.push(o) as number; // número de objeto = posición
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add(''); // páginas: se llena al final
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  add(`<< /Title ${pdfString(title)} /Producer (Banca agentica) >>`);
  const kids: number[] = [];
  for (const p of pages) {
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

export { niceStep } from './format';
