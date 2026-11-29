// D31: saldo ocioso y redondeo prendidos. De punta a punta con el agente real en memoria:
// - el saldo quieto propone pasar parte a dólares cuando no hay otra propuesta ni un pago fijo por recordar;
// - se configuran desde el chat sin IA ("redondea mis gastos a 5 mil", "el saldo ocioso a 6 horas");
// - "reglas" y /reglas las describen como activas.
import { beforeEach, describe, expect, it } from 'vitest';
import { resetDemo } from '@/app/panel/demo';
import { getNotifier } from '@/lib/agent';
import { parseTool } from '@/lib/agent/tool-parse';
import { FRANCISCO_ID } from '@/lib/belo';
import { processInbound } from '@/lib/channels/inbound';
import { getOrchestrator } from '@/lib/orchestrator';
import { runPipeline } from '@/lib/orchestrator/pipeline';
import { getRules } from '@/lib/rules/store';
import { advanceClock } from '@/lib/watcher';

const escribe = async (text: string) =>
  (await processInbound({ channel: 'web', from: FRANCISCO_ID, text, at: new Date().toISOString() })).reply;
const param = (type: string, key: string) => getRules(FRANCISCO_ID).find((r) => r.type === type)?.params[key];

describe('saldo ocioso y redondeo prendidos (D31)', () => {
  beforeEach(async () => {
    await resetDemo();
  });

  it('las dos reglas arrancan prendidas', () => {
    const rules = getRules(FRANCISCO_ID);
    expect(rules.find((r) => r.type === 'idle_balance')?.active).toBe(true);
    expect(rules.find((r) => r.type === 'round_up')?.active).toBe(true);
  });

  it('con 4 horas sin movimiento propone pasar a dólares la mitad de lo que pasa del colchón', async () => {
    const r = await runPipeline(FRANCISCO_ID, await advanceClock(4));
    const p = r.created.find((x) => x.ruleType === 'idle_balance');
    expect(p, JSON.stringify(r)).toBeDefined();
    expect(p!.calculation).toBe('$1.450.000 - $300.000 = $1.150.000 × 50% = $575.000');
    expect(getOrchestrator().pendingProposal(FRANCISCO_ID)?.id).toBe(p!.id);
    expect(getNotifier().list(FRANCISCO_ID).some((m) => m.from === 'agente' && m.text.includes('575.000'))).toBe(true);
  });

  it('no le quita el lugar a otra propuesta que espera respuesta', async () => {
    await escribe('mándale 50 mil a mamá');
    const before = getOrchestrator().pendingProposal(FRANCISCO_ID);
    expect(before).toBeDefined();
    // El evento del vigía sin mover el reloj (avanzar 4 h vencería la propuesta de mamá, que dura 15 min)
    const r = await runPipeline(FRANCISCO_ID, [
      { kind: 'idle_balance', available: { amount: '1450000.00', currency: 'COLt' }, idleSince: '2026-11-28T08:30:00-05:00' },
    ]);
    expect(r.created.some((x) => x.ruleType === 'idle_balance')).toBe(false);
    expect(getOrchestrator().pendingProposal(FRANCISCO_ID)?.id).toBe(before!.id);
  });

  it('se configuran desde el chat sin IA', async () => {
    expect(await escribe('redondea mis gastos a 5 mil')).toContain('redondeo tus gastos a $5.000');
    expect(param('round_up', 'multiple')).toBe('5000');
    expect(await escribe('el saldo ocioso a 6 horas')).toContain('si tus pesos llevan 6 horas quietos');
    expect(param('idle_balance', 'idleHours')).toBe('6');
  });

  it('"reglas" las cuenta entre lo que propone', async () => {
    const r = await escribe('reglas');
    expect(r).toContain('4 horas sin moverse');
    expect(r).toContain('Redondear tus gastos del día a $10.000');
  });
});

describe('atajos de configuración (parseTool)', () => {
  it.each([
    ['redondea mis gastos a 5 mil', { type: 'edit_rule', field: 'roundMultiple', value: '5000' }],
    ['pon el redondeo en 20000', { type: 'edit_rule', field: 'roundMultiple', value: '20000' }],
    ['el saldo ocioso a 6 horas', { type: 'edit_rule', field: 'idleHours', value: '6' }],
    ['avísame del saldo quieto cada 8 horas', { type: 'edit_rule', field: 'idleHours', value: '8' }],
  ])('"%s"', (text, expected) => {
    expect(parseTool(text)).toEqual(expected);
  });
});
