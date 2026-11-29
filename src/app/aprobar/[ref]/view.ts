// Textos y cuentas de la pantalla /aprobar, sin React, para poder probarlos.
import type { Proposal } from '@/contratos';

/** "Pasar a dólares digitales (USDT)", "Pasar a pesos digitales (COLt)" o "Enviar a Mamá (@mama-gomez)". */
export function destinationText(p: Pick<Proposal, 'action' | 'to'> & { inputs?: Proposal['inputs'] }): string {
  if (p.action === 'transfer_belotag') {
    const tag = p.to?.belotag ?? 'otro belotag';
    const name = p.inputs?.contact ?? p.inputs?.bill;
    return name ? `Enviar a ${name} (${tag})` : `Enviar a ${tag}`;
  }
  return `Pasar a ${p.to?.currency === 'USDT' ? 'dólares digitales (USDT)' : 'pesos digitales (COLt)'}`;
}

/** Segundos que le quedan a la aprobación con el reloj de la demo. Nunca negativo. */
export function secondsLeft(expiresAt: string, now: string): number {
  const ms = Date.parse(expiresAt) - Date.parse(now);
  return Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 1000)) : 0;
}

/**
 * ¿La plata de esta operación queda marcada en un sobre? Un envío a otra persona no, y un cambio de moneda
 * que pide Francisco o que propone la alerta del dólar tampoco: solo cambia de moneda.
 */
export function showsEnvelope(p: Pick<Proposal, 'action'> & Partial<Pick<Proposal, 'ruleType' | 'envelopes'>>): boolean {
  if (p.action === 'transfer_belotag') return false;
  if (p.envelopes?.length) return true;
  if (p.action === 'convert' && (p.ruleType === 'manual_transfer' || p.ruleType === 'fx_alert' || p.ruleType === 'income_split')) {
    return false;
  }
  return true;
}

/** La etiqueta de arriba: qué tipo de operación es. */
export function operationLabel(p: Pick<Proposal, 'action'> & Partial<Pick<Proposal, 'ruleType'>>): string {
  if (p.action === 'transfer_belotag') return p.ruleType === 'bill_reminder' ? 'Pago de un recordatorio' : 'Envío por belotag';
  if (p.action === 'envelope_only') return 'Apartado de ahorro';
  if (p.ruleType === 'income_split') return 'Reparto del pago · conversión';
  if (p.ruleType === 'manual_transfer' || p.ruleType === 'fx_alert') return 'Cambio de moneda';
  return 'Apartado de ahorro · conversión';
}

/**
 * Las herramientas del MCP de Belo que usa una operación, en orden (el sponsor es esencial: sin Belo no hay
 * cotización ni aprobación). Un sobre no pasa por Belo: lista vacía.
 */
export function beloSteps(p: Pick<Proposal, 'action'>): { tool: string; what: string }[] {
  if (p.action === 'envelope_only') return [];
  const swap = p.action === 'convert';
  const preview = swap
    ? // En Belo real la tasa viene en la misma cotización (belo_get_fx_rate es solo del simulador)
      [{ tool: 'belo_preview_swap', what: 'cotiza el cambio con la tasa de hoy, sin mover plata' }]
    : [
        { tool: 'belo_list_contacts', what: 'busca el belotag del contacto' },
        { tool: 'belo_preview_transfer', what: 'cotiza el envío por belotag, sin comisión' },
      ];
  return [
    { tool: 'belo_get_balances', what: 'lee tu saldo' },
    ...preview,
    // Mismos nombres que el MCP real de Belo: un confirm por tipo de operación
    { tool: swap ? 'belo_confirm_swap' : 'belo_confirm_transfer', what: 'deja la operación esperando tu aprobación' },
    { tool: 'Aprobación en Belo', what: 'tú escribes el código; el agente nunca lo ve' },
    { tool: 'belo_get_transaction', what: 'confirma que quedó hecha' },
  ];
}
