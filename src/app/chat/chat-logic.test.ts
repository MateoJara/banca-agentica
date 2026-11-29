// Lógica del chat web: negritas de WhatsApp, links de aprobación, viñetas y botones de las tarjetas.
import { describe, expect, it } from 'vitest';
import { openCardIndex, splitAgentText, splitBold } from './chat-logic';

describe('splitBold', () => {
  it('marca *negritas* como WhatsApp y deja el resto igual', () => {
    expect(splitBold('Escribe *saldo* o *menú*')).toEqual([
      { text: 'Escribe ', bold: false },
      { text: 'saldo', bold: true },
      { text: ' o ', bold: false },
      { text: 'menú', bold: true },
    ]);
  });
  it('no interpreta HTML: un <script> queda como texto', () => {
    expect(splitBold('<script>alert(1)</script>')).toEqual([{ text: '<script>alert(1)</script>', bold: false }]);
  });
  it('asteriscos sueltos, vacíos o entre líneas no son negrita', () => {
    expect(splitBold('2 * 3 = 6')).toEqual([{ text: '2 * 3 = 6', bold: false }]);
    expect(splitBold('**')).toEqual([{ text: '**', bold: false }]);
    expect(splitBold('*a\nb*').every((p) => !p.bold)).toBe(true);
  });
});

describe('splitAgentText', () => {
  it('el link de /aprobar sale como bloque aparte, y antes y después las líneas', () => {
    const blocks = splitAgentText('Perfecto, apruébalo aquí:\n/aprobar/op-123\nEl link vence en 15 minutos.');
    expect(blocks.map((b) => (b.kind === 'link' ? `LINK ${b.href}` : b.text))).toEqual([
      'Perfecto, apruébalo aquí:',
      'LINK /aprobar/op-123',
      'El link vence en 15 minutos.',
    ]);
  });
  it('también reconoce links completos (WhatsApp necesita la URL entera)', () => {
    expect(splitAgentText('Abre https://demo.app/aprobar/op-1 ya').filter((b) => b.kind === 'link')).toHaveLength(1);
  });
  it('las viñetas "• " se marcan y se les quita el símbolo', () => {
    const blocks = splitAgentText('Tus metas:\n• Viaje: 31%\n• Moto: 0%');
    expect(blocks).toEqual([
      { key: '0-0', kind: 'line', text: 'Tus metas:', bullet: false },
      { key: '0-1', kind: 'line', text: 'Viaje: 31%', bullet: true },
      { key: '0-2', kind: 'line', text: 'Moto: 0%', bullet: true },
    ]);
  });
  it('quita líneas vacías de los bordes pero conserva las de en medio', () => {
    const texts = splitAgentText('\nHola\n\nChao\n').map((b) => (b.kind === 'line' ? b.text : ''));
    expect(texts).toEqual(['Hola', '', 'Chao']);
  });
  it('las claves no se repiten', () => {
    const keys = splitAgentText('a\n/aprobar/x\nb\n/aprobar/y\nc').map((b) => b.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('openCardIndex', () => {
  const agente = { from: 'agente' as const };
  const francisco = { from: 'francisco' as const };
  const propuesta = { from: 'agente' as const, card: { kind: 'proposal' } };
  const aviso = { from: 'agente' as const, card: { kind: 'reminder' } };
  const saldo = { from: 'agente' as const, card: { kind: 'balance' } };

  it('sin tarjetas de propuesta, ninguna muestra botones', () => {
    expect(openCardIndex([agente, francisco, saldo])).toBe(-1);
  });
  it('la última propuesta o aviso muestra botones mientras Francisco no responda', () => {
    expect(openCardIndex([propuesta, agente])).toBe(0);
    expect(openCardIndex([propuesta, francisco, agente, aviso])).toBe(3);
    expect(openCardIndex([propuesta, saldo])).toBe(0);
  });
  it('un texto del agente que pide *sí, adelante* también muestra botones; uno con error no', () => {
    const pide = { from: 'agente' as const, text: 'Te recuerdo el internet. ¿Lo pago? Dime *sí, adelante* o *no, gracias*.' };
    expect(openCardIndex([propuesta, francisco, pide])).toBe(2);
    expect(openCardIndex([{ ...pide, error: true }])).toBe(-1);
    expect(openCardIndex([{ from: 'francisco' as const, text: 'Dime *sí, adelante*' }])).toBe(-1);
  });
  it('una factura muestra botones solo si se pudo proponer el pago', () => {
    const conPropuesta = { from: 'agente' as const, card: { kind: 'invoice', proposal: { id: 'p' } } };
    const sinPropuesta = { from: 'agente' as const, card: { kind: 'invoice' } };
    expect(openCardIndex([conPropuesta])).toBe(0);
    expect(openCardIndex([sinPropuesta])).toBe(-1);
  });
  it('si Francisco escribió después, los botones se ocultan', () => {
    expect(openCardIndex([propuesta, francisco])).toBe(-1);
    expect(openCardIndex([propuesta, francisco, agente])).toBe(-1);
  });
});

describe('pegar texto de varias líneas', () => {
  it('reconoce cuándo un texto pegado trae varias líneas con contenido', async () => {
    const { isMultiline, MAX_PASTE_CHARS } = await import('./chat-logic');
    const { MAX_INVOICE_CHARS } = await import('@/lib/invoices/extract');
    expect(isMultiline('Cuenta de cobro\nTOTAL $89.900')).toBe(true);
    expect(isMultiline('Cuenta de cobro\r\n\r\nTOTAL $89.900')).toBe(true);
    expect(isMultiline('saldo')).toBe(false);
    expect(isMultiline('saldo\n\n   ')).toBe(false);
    expect(MAX_PASTE_CHARS).toBe(MAX_INVOICE_CHARS);
  });
});

describe('mensajes nuevos del servidor', () => {
  it('no repite lo ya pintado ni lo que llegó en una consulta anterior', async () => {
    const { newServerMessages } = await import('./chat-logic');
    const msgs = [{ id: 1 }, { id: 2 }, { id: 2 }, { id: 3 }];
    expect(newServerMessages(msgs, 0, new Set()).map((m) => m.id)).toEqual([1, 2, 3]);
    expect(newServerMessages(msgs, 1, new Set([3])).map((m) => m.id)).toEqual([2]);
    expect(newServerMessages(msgs, 3, new Set())).toEqual([]);
  });
});
