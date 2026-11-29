// Recordatorios creados desde el chat ("recuérdame pagar Netflix el 4") y el aviso de pagos en dólares,
// con los módulos reales y sin IA.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getNotifier } from '@/lib/agent';
import { FRANCISCO_ID } from '@/lib/belo';
import { processInbound } from '@/lib/channels/inbound';
import { getOrchestrator, resetOrchestrator } from '@/lib/orchestrator';
import { runPipeline } from '@/lib/orchestrator/pipeline';
import { advanceClock, resetDemo, setDollarRate } from '@/lib/watcher';
import { safeReply } from './conversation';

// IA simulada solo para las pruebas que la necesitan: con ia.reply en null la IA "falla" y el chat sigue sin ella,
// como siempre (el cliente se crea una vez al cargar el módulo, por eso siempre existe)
const ia = vi.hoisted(() => ({ reply: null as string | null }));
vi.mock('@/lib/agent/llm', async (orig) => {
  const real = await orig<typeof import('@/lib/agent/llm')>();
  return { ...real, llmFromEnv: () => ({
      complete: async () => {
        if (ia.reply === null) throw new Error('IA apagada en esta prueba');
        return ia.reply;
      },
    }),
  };
});

const say = (text: string) =>
  processInbound({ channel: 'web', from: FRANCISCO_ID, text, at: new Date().toISOString() }).then((r) => r.reply);
const chat = () =>
  getNotifier()
    .list(FRANCISCO_ID)
    .map((m) => m.text)
    .join('\n---\n');

beforeEach(async () => {
  ia.reply = null;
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
    expect(getOrchestrator().customBills(FRANCISCO_ID)).toHaveLength(1);
  });

  it('el mismo nombre otra vez reemplaza el recordatorio, no lo duplica', async () => {
    await say('recuérdame pagar Netflix el 30');
    await say('recuérdame pagar netflix el 5');
    const bills = getOrchestrator().customBills(FRANCISCO_ID);
    expect(bills).toHaveLength(1);
    expect(bills[0].dueDay).toBe(5);
  });

  it('un pago en dólares avisa un día antes cuánto sale en pesos hoy y al promedio, una sola vez', async () => {
    getOrchestrator().addBill(FRANCISCO_ID, { name: 'Netflix', dueDay: 30, amount: { amount: '15.49', currency: 'USDT' } });
    await say('saldo');
    await runPipeline(FRANCISCO_ID, await setDollarRate('4200'));
    await runPipeline(FRANCISCO_ID, await advanceClock(24)); // dom 29: vence mañana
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

describe('la IA no guarda recordatorios que Francisco no pidió', () => {
  // Una cuenta de cobro sin belotag no va a los guardianes de facturas: llega a la IA
  const factura = 'Administración Edificio Los Cerezos, cuota de diciembre por doscientos diez mil, se paga antes del cinco';
  const iaConRecordatorio = (reply: string) =>
    JSON.stringify({ reply, action: { type: 'add_reminder', name: 'Administración Edificio Los Cerezos', dueDay: 5 } });

  it('ante una factura pegada, la IA pide add_reminder pero no se guarda nada', async () => {
    ia.reply = iaConRecordatorio('¿Quieres que te ayude a ponerle un recordatorio cada mes?');
    const r = await say(factura);
    expect(r).toBe('¿Quieres que te ayude a ponerle un recordatorio cada mes?');
    expect(r).not.toContain('guardé');
    expect(getOrchestrator().customBills(FRANCISCO_ID)).toHaveLength(0);
  });

  it('aunque la IA no pregunte, sin un "recuérdame" de Francisco tampoco se guarda', async () => {
    ia.reply = iaConRecordatorio('Uy, la administración 🏢');
    await say(factura);
    expect(getOrchestrator().customBills(FRANCISCO_ID)).toHaveLength(0);
  });

  it('si Francisco lo pide con palabras claras, sí se guarda', async () => {
    ia.reply = iaConRecordatorio('Dale 🙌');
    expect(await say('acuérdame de la administración, avísame antes del cinco porfa')).toContain('guardé tu recordatorio');
    expect(getOrchestrator().customBills(FRANCISCO_ID)).toHaveLength(1);
  });
});
