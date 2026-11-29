// Textos y cuentas de la pantalla /aprobar.
import { describe, expect, it } from 'vitest';
import { beloSteps, destinationText, operationLabel, secondsLeft, showsEnvelope } from './view';

describe('destinationText', () => {
  it('según la acción y la moneda', () => {
    expect(destinationText({ action: 'convert', to: { currency: 'USDT' } })).toBe('Pasar a dólares digitales (USDT)');
    expect(destinationText({ action: 'convert', to: { currency: 'COLt' } })).toBe('Pasar a pesos digitales (COLt)');
    expect(destinationText({ action: 'transfer_belotag', to: { belotag: '@sofi' } })).toBe('Enviar a @sofi');
    expect(destinationText({ action: 'transfer_belotag' })).toBe('Enviar a otro belotag');
    expect(destinationText({ action: 'transfer_belotag', to: { belotag: '@pipe123' }, inputs: { contact: 'Primo Pipe' } })).toBe(
      'Enviar a Primo Pipe (@pipe123)',
    );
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

describe('cambios de moneda y reparto (D15, D20)', () => {
  it('un cambio pedido por Francisco o por la alerta del dólar no va a un sobre', () => {
    expect(showsEnvelope({ action: 'convert', ruleType: 'manual_transfer' })).toBe(false);
    expect(showsEnvelope({ action: 'convert', ruleType: 'fx_alert' })).toBe(false);
  });
  it('el reparto del pago sí: impuestos y ahorro', () => {
    expect(
      showsEnvelope({ action: 'convert', ruleType: 'income_split', envelopes: [{ envelopeId: 'env-ahorro', amount: { amount: '1', currency: 'USDT' } }] }),
    ).toBe(true);
  });
  it('la etiqueta dice qué tipo de operación es', () => {
    expect(operationLabel({ action: 'convert', ruleType: 'manual_transfer' })).toBe('Cambio de moneda');
    expect(operationLabel({ action: 'convert', ruleType: 'fx_alert' })).toBe('Cambio de moneda');
    expect(operationLabel({ action: 'convert', ruleType: 'income_split' })).toBe('Reparto del pago · conversión');
    expect(operationLabel({ action: 'transfer_belotag', ruleType: 'bill_reminder' })).toBe('Pago de un recordatorio');
    expect(operationLabel({ action: 'envelope_only', ruleType: 'manual_transfer' })).toBe('Apartado de ahorro');
  });
});

describe('beloSteps (el sponsor visible)', () => {
  it('un cambio de moneda cotiza con belo_preview_swap y termina en belo_get_transaction', () => {
    const tools = beloSteps({ action: 'convert' }).map((s) => s.tool);
    expect(tools).toEqual(['belo_get_balances', 'belo_preview_swap', 'belo_confirm_swap', 'Aprobación en Belo', 'belo_get_transaction']);
  });
  it('un envío usa los contactos y belo_preview_transfer; un sobre no pasa por Belo', () => {
    expect(beloSteps({ action: 'transfer_belotag' }).map((s) => s.tool)).toContain('belo_preview_transfer');
    expect(beloSteps({ action: 'envelope_only' })).toEqual([]);
  });
});
