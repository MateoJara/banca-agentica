// D15 Recordatorio de pago: un día antes del vencimiento, una vez por pago y vencimiento.
import { describe, expect, it } from 'vitest';
import type { Rule } from '@/contratos';
import { explainProposal, explainResult } from '@/lib/agent/explainer';
import { billIdemKey, daysUntil, evaluateBillReminders, nextDueDate, type Bill } from './bills';

const rule: Rule = { id: 'r-b', userId: 'francisco', type: 'bill_reminder', params: { daysBefore: '1' }, active: true };
const internet: Bill = { id: 'bill-internet', name: 'Internet', belotag: '@conexion-hogar', amount: '89900.00', currency: 'COLt', dueDay: 30 };
const arriendo: Bill = { id: 'bill-arriendo', name: 'Arriendo', belotag: '@daniel-apto', amount: '1100000.00', currency: 'COLt', dueDay: 1 };
const base = {
  userId: 'francisco',
  rule,
  bills: [arriendo, internet],
  balance: { amount: '1450000.00', currency: 'COLt' as const },
  now: '2026-11-29T10:00:00-05:00',
  existingIdemKeys: new Set<string>(),
};

describe('fechas de vencimiento', () => {
  it('el próximo vencimiento salta al mes siguiente y respeta meses cortos', () => {
    expect(nextDueDate(30, '2026-11-29T10:00:00-05:00')).toBe('2026-11-30');
    expect(nextDueDate(1, '2026-11-29T10:00:00-05:00')).toBe('2026-12-01');
    expect(nextDueDate(31, '2027-02-10T10:00:00-05:00')).toBe('2027-02-28');
    expect(nextDueDate(5, '2026-12-20T10:00:00-05:00')).toBe('2027-01-05');
  });
  it('cuenta días en hora Bogotá (las 11 p.m. siguen siendo hoy)', () => {
    expect(daysUntil('2026-11-30', '2026-11-29T23:30:00-05:00')).toBe(1);
  });
});

describe('evaluateBillReminders', () => {
  it('el domingo 29 recuerda el internet que vence el 30 y propone pagarlo por belotag', () => {
    const d = evaluateBillReminders(base)!;
    expect(d).toMatchObject({
      ruleType: 'bill_reminder',
      action: 'transfer_belotag',
      amount: { amount: '89900.00', currency: 'COLt' },
      to: { belotag: '@conexion-hogar' },
      balanceAfter: { amount: '1360100.00', currency: 'COLt' },
      idemKey: billIdemKey('francisco', 'bill-internet', '2026-11-30'),
    });
  });

  it('el sábado 28 todavía no recuerda nada (faltan 2 días)', () => {
    expect(evaluateBillReminders({ ...base, now: '2026-11-28T09:00:00-05:00' })).toBeNull();
  });

  it('una vez recordado pasa al siguiente que vence, y no propone si no alcanza', () => {
    const yaInternet = new Set([billIdemKey('francisco', 'bill-internet', '2026-11-30')]);
    const lunes = '2026-11-30T09:00:00-05:00'; // internet hoy, arriendo mañana
    expect(evaluateBillReminders({ ...base, now: lunes, existingIdemKeys: yaInternet })?.to?.belotag).toBe('@daniel-apto');
    expect(evaluateBillReminders({ ...base, now: lunes, existingIdemKeys: yaInternet, balance: { amount: '50000.00', currency: 'COLt' } })).toBeNull();
  });

  it('el mensaje dice qué, cuándo, a quién y cuánto queda; el resultado lo confirma', () => {
    const d = evaluateBillReminders(base)!;
    const { short } = explainProposal(d);
    expect(short).toContain('Te recuerdo: Internet vence mañana (30 nov).');
    expect(short).toContain('*sí, adelante*');
    expect(explainResult({ status: 'success' }, d)).toBe('Hecho: pagué Internet, $89.900 a @conexion-hogar. Te quedan $1.360.100 en pesos. Quedó en tu historial y cuenta en tu resumen.');
  });
});
