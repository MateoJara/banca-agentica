// La hora de cada fila de la bitácora: una rechazada sin operación dice cuándo se propuso, no la hora de vencimiento.
import { describe, expect, it } from 'vitest';
import { when } from './log-time';
import type { LogEntry } from './bitacora';

const p = { expiresAt: '2026-11-28T14:15:00.000Z', status: 'rejected' } as LogEntry['proposal'];

describe('hora de la bitácora', () => {
  it('rechazada sin operación: cuándo se propuso', () => {
    expect(when(p, undefined, false)).toMatch(/^propuesta .*09:00/);
  });
  it('vencida: cuándo venció', () => {
    expect(when({ ...p, status: 'expired' }, undefined, false)).toMatch(/^venció .*09:15/);
  });
  it('esperando: cuándo vence', () => {
    expect(when({ ...p, status: 'proposed' }, undefined, true)).toMatch(/^vence .*09:15/);
  });
});
