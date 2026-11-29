// H-71 en el chat: "¿me alcanza?" usa el colchón editado y "deja siempre…" lo guarda (con IA simulada).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FRANCISCO_ID } from '@/lib/belo';
import { resetOrchestrator } from '@/lib/orchestrator';
import { getRules, updateRules } from './store';

const cushion = () => getRules(FRANCISCO_ID).find((r) => r.type === 'idle_balance')!.params.cushion;

// La IA devuelve set_cushion con el monto que le pasemos
let aiAmount = '500000';
vi.mock('@/lib/agent/llm', async (orig) => {
  const real = await orig<typeof import('@/lib/agent/llm')>();
  return {
    ...real,
    // Con IA, el chat prueba primero la conversación (D15) y luego el intérprete: cada uno con su formato
    llmFromEnv: () => ({
      complete: async ({ system }: { system: string }) =>
        system.includes('intérprete')
          ? JSON.stringify({ type: 'set_cushion', amount: aiAmount })
          : JSON.stringify({ reply: 'Dale, lo dejo así.', action: { type: 'set_cushion', amount: aiAmount } }),
    }),
  };
});

const { replyTo } = await import('@/lib/agent');
const say = (text: string) => replyTo({ channel: 'web', from: FRANCISCO_ID, text, at: '2026-11-28T10:00:00-05:00' });

beforeEach(() => resetOrchestrator());

describe('H-71 colchón desde el chat', () => {
  it('"¿me alcanza?" usa el colchón editado en /reglas', async () => {
    updateRules(FRANCISCO_ID, { cushion: '500.000' });
    expect(await say('¿me alcanza para 280 mil?')).toContain('colchón de $500.000');
  });

  it('"deja siempre 500 mil" guarda el colchón', async () => {
    aiAmount = '500000';
    expect(await say('deja siempre 500 mil')).toContain('tu colchón ahora es $500.000');
    expect(cushion()).toBe('500000');
  });

  it('con centavos no se guarda (antes se leía como 30 millones)', async () => {
    aiAmount = '300000.50';
    expect(await say('deja siempre 300 mil y 50 centavos')).toContain('sin centavos');
    expect(cushion()).toBe('300000');
  });
});
