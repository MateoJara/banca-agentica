// Aviso de que la aprobación está por vencer.
import { describe, expect, it } from 'vitest';
import { countdownAnnouncement, countdownStage } from './countdown-alert';

describe('countdownStage', () => {
  it.each([
    [900, 'normal'],
    [121, 'normal'],
    [120, 'warn'],
    [1, 'warn'],
    [0, 'expired'],
    [-5, 'expired'],
  ] as const)('%i s → %s', (s, stage) => {
    expect(countdownStage(s)).toBe(stage);
  });
});

describe('countdownAnnouncement', () => {
  it('anuncia solo al cruzar cada umbral', () => {
    expect(countdownAnnouncement(121, 120)).toBe('Quedan 2 minutos para aprobar.');
    expect(countdownAnnouncement(120, 119)).toBeNull();
    expect(countdownAnnouncement(61, 60)).toBe('Queda 1 minuto para aprobar.');
    expect(countdownAnnouncement(1, 0)).toBe('Se acabó el tiempo para aprobar.');
    expect(countdownAnnouncement(0, 0)).toBeNull();
  });

  it('si el navegador se salta segundos (pestaña en segundo plano) igual anuncia', () => {
    expect(countdownAnnouncement(130, 100)).toBe('Quedan 2 minutos para aprobar.');
    expect(countdownAnnouncement(100, 30)).toBe('Queda 1 minuto para aprobar.');
    expect(countdownAnnouncement(100, 0)).toBe('Se acabó el tiempo para aprobar.');
  });

  it('una página que abre con menos de 2 minutos no anuncia de entrada', () => {
    expect(countdownAnnouncement(90, 90)).toBeNull();
  });
});
