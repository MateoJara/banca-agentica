// Recorrido guiado desde el chat: cada botón hace el mismo paso del panel y el agente responde en el chat.
import { beforeEach, describe, expect, it } from 'vitest';
import { getNotifier } from '@/lib/agent';
import { LAURA_ID } from '@/lib/belo';
import { runDemoStep } from './demo-actions';

const chat = () =>
  getNotifier()
    .list(LAURA_ID)
    .map((m) => m.text)
    .join('\n---\n');

beforeEach(async () => {
  await runDemoStep('reiniciar');
});

describe('recorrido guiado', () => {
  it('pago → reparto; dólar alto con el reparto pendiente no manda alerta; reiniciar limpia todo', async () => {
    expect(await runDemoStep('pago')).toEqual({ ok: true });
    expect(chat()).toContain('¡Te llegó tu pago de USD 1.800!');
    expect(await runDemoStep('dolar-alto')).toEqual({ ok: true });
    expect(chat()).not.toContain('Ojo: el dólar'); // nunca dos propuestas esperando a la vez
    expect(await runDemoStep('reiniciar')).toEqual({ ok: true });
    expect(chat()).toBe('');
  });

  it('pasar un día dos veces llega al recordatorio del internet', async () => {
    await runDemoStep('dia-siguiente'); // dom 29: internet vence mañana
    expect(chat()).toContain('Te recuerdo: Internet vence mañana (30 nov).');
  });

  it('un paso desconocido no hace nada', async () => {
    expect(await runDemoStep('otro' as never)).toEqual({ ok: false, error: 'Paso desconocido' });
  });
});
