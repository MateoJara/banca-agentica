// Recordatorios creados desde el chat ("recuérdame pagar Netflix el 4") y el aviso de pagos en dólares,
// con los módulos reales y sin IA.
import { beforeEach, describe, expect, it } from 'vitest';
import { getNotifier } from '@/lib/agent';
import { LAURA_ID } from '@/lib/belo';
import { processInbound } from '@/lib/channels/inbound';
import { getOrchestrator, resetOrchestrator } from '@/lib/orchestrator';
import { runPipeline } from '@/lib/orchestrator/pipeline';
import { advanceClock, resetDemo, setDollarRate } from '@/lib/watcher';
import { safeReply } from './conversation';

const say = (text: string) =>
  processInbound({ channel: 'web', from: LAURA_ID, text, at: new Date().toISOString() }).then((r) => r.reply);
const chat = () =>
  getNotifier()
    .list(LAURA_ID)
    .map((m) => m.text)
    .join('\n---\n');

beforeEach(async () => {
  await resetDemo();
  resetOrchestrator();
  getNotifier().reset();
});

describe('recordatorios desde el chat', () => {
  it('"recuérdame pagar Netflix el 30" lo guarda y aparece en "¿qué pagos tengo?"', async () => {
    expect(await say('recuérdame pagar Netflix el 30')).toBe(
      'Listo, guardé tu recordatorio: Netflix, el 30 de cada mes. Te aviso un día antes.',
    );
    expect(await say('¿qué pagos tengo?')).toContain('• Netflix: vence el 30 nov');
    expect(getOrchestrator().customBills(LAURA_ID)).toHaveLength(1);
  });

  it('el mismo nombre otra vez reemplaza el recordatorio, no lo duplica', async () => {
    await say('recuérdame pagar Netflix el 30');
    await say('recuérdame pagar netflix el 5');
    const bills = getOrchestrator().customBills(LAURA_ID);
    expect(bills).toHaveLength(1);
    expect(bills[0].dueDay).toBe(5);
  });

  it('un pago en dólares avisa un día antes cuánto sale en pesos hoy y al promedio, una sola vez', async () => {
    getOrchestrator().addBill(LAURA_ID, { name: 'Netflix', dueDay: 30, amount: { amount: '15.49', currency: 'USDT' } });
    await say('saldo');
    await runPipeline(LAURA_ID, await setDollarRate('4200'));
    await runPipeline(LAURA_ID, await advanceClock(24)); // dom 29: vence mañana
    const c = chat();
    expect(c).toContain('Te recuerdo: Netflix vence mañana (30 nov).');
    expect(c).toContain('Son USD 15,49: con el dólar de hoy ($4.200) te salen $65.058; al promedio del mes ($3.950) serían $61.185.');
    expect(c).toContain('Hoy el dólar está alto');
    expect(c).toContain('Ese pago lo haces tú; yo solo te aviso.');
    await say('hola'); // otro mensaje el mismo día no repite el aviso
    expect(chat().match(/Te recuerdo: Netflix/g)).toHaveLength(1);
  });
});

describe('la IA no promete lo que no hizo', () => {
  it.each(['Claro que sí, te lo tengo presente para el viernes', 'Listo', 'Ya lo anoté', 'Queda agendado'])(
    'sin acción descarta "%s"',
    (t) => {
      expect(safeReply(t)).toBeNull();
    },
  );
  it('con la acción real sí deja la frase', () => {
    expect(safeReply('Listo, te lo recuerdo', { hasAction: true })).toBe('Listo, te lo recuerdo');
  });
});

describe('barandales de la IA (revisión)', () => {
  it.each(['¡Listo, ya te cambié los dólares!', '¡Ya está!', 'Ya quedó.', 'Te mandé la plata a tu mamá'])(
    'sin acción descarta "%s"',
    (t) => {
      expect(safeReply(t)).toBeNull();
    },
  );
  it('con una acción que solo propone (cambiar, enviar), tampoco puede darlo por hecho', () => {
    expect(safeReply('Ya te cambié los dólares', { hasAction: true, actionType: 'convert' })).toBeNull();
    expect(safeReply('Va, te armo la propuesta', { hasAction: true, actionType: 'convert' })).toBe('Va, te armo la propuesta');
  });
  it('con una acción que se hace de una vez (crear meta, recordatorio), sí', () => {
    expect(safeReply('Listo, ya te la guardé', { hasAction: true, actionType: 'create_goal' })).toBe('Listo, ya te la guardé');
  });
  it.each(['Tienes como doscientos mil pesos libres', 'Ahorras el veinte por ciento', 'Son unas cincuenta lucas'])(
    'cifras en palabras: descarta "%s"',
    (t) => {
      expect(safeReply(t)).toBeNull();
    },
  );
});
