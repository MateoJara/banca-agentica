// Textos de las tarjetas del chat.
import { describe, expect, it } from 'vitest';
import { proposalContext, proposalDestination, proposalLabel, rateLabel } from './cards-view';

describe('rateLabel', () => {
  it('tasa efectiva anual con coma y sin ",0"', () => {
    expect(rateLabel('0.14')).toBe('14% E.A.');
    expect(rateLabel('0.105')).toBe('10,5% E.A.');
    expect(rateLabel('0')).toBe('0% E.A.');
  });
});

describe('proposalDestination', () => {
  it('según la acción y la moneda', () => {
    expect(proposalDestination({ action: 'transfer_belotag', belotag: '@mama-francisco' })).toBe('Enviar a @mama-francisco');
    expect(proposalDestination({ action: 'transfer_belotag' })).toBe('Enviar a tu contacto');
    expect(proposalDestination({ action: 'convert', toCurrency: 'USDT' })).toBe('Pasar a dólares digitales (USDT)');
    expect(proposalDestination({ action: 'convert', toCurrency: 'COLt' })).toBe('Pasar a pesos digitales (COLt)');
    expect(proposalDestination({ action: 'envelope_only' })).toBe('Apartar en tu sobre');
  });
});

describe('proposalContext y proposalLabel', () => {
  it('quita "Te propongo…" y "Te quedarían…" (la tarjeta ya los muestra) y las viñetas', () => {
    expect(
      proposalContext([
        '¡Te llegó tu pago de USD 1.800!',
        'Te propongo repartirlo así:',
        '• Impuestos: USD 270 (15%)',
        'Te quedarían $1.000.000 en pesos.',
      ]),
    ).toEqual(['¡Te llegó tu pago de USD 1.800!', 'Impuestos: USD 270 (15%)']);
  });
  it('en la alerta del dólar deja la línea que dice cuánto recibe', () => {
    expect(proposalContext(['Te propongo cambiar USD 220 y recibes $925.050.'])).toEqual(['Te propongo cambiar USD 220 y recibes $925.050.']);
  });
  it('no repite "Propuesta" en el rótulo', () => {
    expect(proposalLabel('Propuesta')).toBe('Propuesta');
    expect(proposalLabel('Alerta del dólar')).toBe('Propuesta · Alerta del dólar');
  });
});
