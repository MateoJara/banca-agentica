// Textos y cuentas de la pantalla /aprobar.
import { describe, expect, it } from 'vitest';
import { destinationText, secondsLeft, showsEnvelope } from './view';

describe('destinationText', () => {
  it('según la acción y la moneda', () => {
    expect(destinationText({ action: 'convert', to: { currency: 'USDT' } })).toBe('a dólares digitales (USDT)');
    expect(destinationText({ action: 'convert', to: { currency: 'COLt' } })).toBe('a pesos digitales (COLt)');
    expect(destinationText({ action: 'transfer_belotag', to: { belotag: '@sofi' } })).toBe('a @sofi');
    expect(destinationText({ action: 'transfer_belotag' })).toBe('a otro belotag');
  });
});

describe('secondsLeft', () => {
  it('cuenta con el reloj de la demo y nunca da negativo', () => {
    expect(secondsLeft('2026-11-28T09:15:00-05:00', '2026-11-28T09:00:00-05:00')).toBe(900);
    expect(secondsLeft('2026-11-28T09:15:00-05:00', '2026-11-28T09:14:59.500-05:00')).toBe(0);
    expect(secondsLeft('2026-11-28T09:00:00-05:00', '2026-11-28T10:00:00-05:00')).toBe(0);
  });
  it('con fechas inválidas da 0 (se muestra como vencida, nunca como abierta)', () => {
    expect(secondsLeft('no es fecha', '2026-11-28T09:00:00-05:00')).toBe(0);
  });
});

describe('showsEnvelope', () => {
  it('un envío a otra persona no va a un sobre', () => {
    expect(showsEnvelope({ action: 'transfer_belotag' })).toBe(false);
    expect(showsEnvelope({ action: 'convert' })).toBe(true);
    expect(showsEnvelope({ action: 'envelope_only' })).toBe(true);
  });
});
