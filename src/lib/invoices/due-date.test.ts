// Fecha límite de una factura: solo la fecha, sin restos de la etiqueta (factura 0014: "vence Fecha de : 6 de…").
import { describe, expect, it } from 'vitest';
import { dueText, extractWithRules } from './extract';
import { SAMPLE_INVOICES } from './history';

describe('dueText', () => {
  it.each([
    ['Fecha de Vencimiento: 6 de diciembre de 2026', '6 de diciembre de 2026'],
    ['FECHA DE VENCIMIENTO: 06/12/2026', '06/12/2026'],
    ['Fecha límite: 30/11/2026', '30/11/2026'],
    ['Vence el 30 de noviembre', '30 de noviembre'],
    ['Pagar antes del 5 de diciembre', '5 de diciembre'],
    ['Vencimiento - 15/12/2026', '15/12/2026'],
    ['Pago oportuno: 10/12/2026', '10/12/2026'],
    ['30/11/2026 (fecha límite)', '30/11/2026'],
  ])('"%s" → "%s"', (line, expected) => {
    expect(dueText(line)).toBe(expected);
  });
});

describe('la factura 0014 leída de PDF', () => {
  it('vence "6 de diciembre de 2026"', () => {
    const r = extractWithRules(
      'Soluciones Digitales & Analítica S.A.S.\nTotal a pagar: $1.150.000\nPagar por Belo a @juanfe_analitica\nFecha de Vencimiento: 6 de diciembre de 2026',
    );
    expect(r.ok && r.fields.dueDate).toBe('6 de diciembre de 2026');
  });

  it('las facturas de ejemplo siguen igual', () => {
    const due = (t: string) => {
      const r = extractWithRules(t);
      return r.ok ? r.fields.dueDate : undefined;
    };
    expect(due(SAMPLE_INVOICES.normal)).toBe('30/11/2026');
    expect(due(SAMPLE_INVOICES.subida)).toBe('30/12/2026');
    expect(due(SAMPLE_INVOICES.otroBelotag)).toBe('5 de diciembre');
  });
});
