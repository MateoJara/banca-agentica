// Cerebro v2 con los módulos reales (vigía, orquestador, BeloMock, reglas) y sin IA: lo que Francisco escribe
// con frases normales ya no cae en "no te entendí".
import { beforeEach, describe, expect, it } from 'vitest';
import { getNotifier } from '@/lib/agent';
import { getBeloMock, FRANCISCO_ID } from '@/lib/belo';
import { processInbound } from '@/lib/channels/inbound';
import { getOrchestrator, resetOrchestrator } from '@/lib/orchestrator';
import { runPipeline } from '@/lib/orchestrator/pipeline';
import { resetDemo, setDollarRate, simulateTransaction } from '@/lib/watcher';
import { NO_ENTENDI } from './router';
import { parseTool } from './tool-parse';

const say = (text: string) =>
  processInbound({ channel: 'web', from: FRANCISCO_ID, text, at: new Date().toISOString() }).then((r) => r.reply);

beforeEach(async () => {
  await resetDemo();
  resetOrchestrator();
  getNotifier().reset();
});

describe('parseTool: frases claras sin IA', () => {
  it.each([
    ['¿Cómo está el dólar hoy?', 'fx'],
    ['a cómo está el dólar', 'fx'],
    ['¿me conviene cambiar?', 'fx'],
    ['quiero ahorrar más', 'save_more'],
    ['sube el ahorro a 25%', 'edit_rule'],
    ['cambia 100 dólares a pesos', 'convert'],
    ['pasa 500 mil a dólares', 'convert'],
    ['aparta 200 mil para el viaje', 'save_to_goal'],
    ['¿en qué he gastado?', 'spending'],
    ['¿qué pagos tengo?', 'reminders'],
  ])('"%s" → %s', (text, type) => {
    expect(parseTool(text)?.type).toBe(type);
  });
  it('no inventa: frases sin monto o ambiguas no son herramientas', () => {
    expect(parseTool('cambia dólares a pesos')).toBeNull();
    expect(parseTool('hola')).toBeNull();
  });
});

describe('herramientas de punta a punta', () => {
  it('"¿cómo está el dólar?" compara con el promedio y dice cuánto tiene libre', async () => {
    const r = await say('¿cómo está el dólar?');
    expect(r).toContain('El dólar está hoy a $4.000, 1,2% por encima del promedio del mes ($3.950).');
    expect(r).toContain('Tienes USD 20,50 libres'); // 120,50 - 100 del sobre Ahorro
    expect(r).not.toBe(NO_ENTENDI);
  });

  it('con el dólar alto, sugiere cambiar una parte', async () => {
    await say('saldo');
    await runPipeline(FRANCISCO_ID, await setDollarRate('4200'));
    expect(await say('a cómo está el dólar')).toContain('Está alto');
  });

  it('"quiero ahorrar más" muestra cuánto aparta y cómo subirlo; "sube el ahorro a 25%" lo cambia', async () => {
    const r = await say('quiero ahorrar más');
    expect(r).toContain('Hoy apartas el 20% de cada pago para ahorro');
    expect(r).toContain('sube el ahorro a 25%');
    expect(await say('sube el ahorro a 25%')).toContain('Listo: desde ahora apartas el 25% de cada pago en dólares para ahorro');
    expect(await say('quiero ahorrar más')).toContain('Hoy apartas el 25%');
  });

  it('"cambia 20 dólares a pesos" propone con la tasa de hoy, se aprueba en Belo y no toca el sobre Ahorro', async () => {
    const r = await say('cambia 20 dólares a pesos');
    expect(r).toContain('Te propongo cambiar USD 20 a pesos: con el dólar a $4.000 recibes $80.000.');
    // Lo que queda es lo libre (20,50 - 20), no todo el saldo en dólares
    expect(r).toContain('Te quedarían 0,50 USDT libres, sin contar tus sobres.');
    const link = await say('sí, adelante');
    const ref = link.match(/aprobar\/([^\s/?]+)/)![1];
    const res = await getOrchestrator().approveOperation(ref, getBeloMock().getApprovalCode(ref)!);
    expect(res.ok).toBe(true);
    expect(await say('saldo')).toContain('$1.530.000'); // 1.450.000 + 80.000
    // Cambiar de moneda no es ahorrar: el sobre Ahorro sigue en 100 USDT
    expect(await say('metas')).toContain('Ahorro: 100,00 USDT de 5.000,00 USDT');
  });

  it('solo cambia lo libre: no toca los sobres en dólares ni el colchón en pesos', async () => {
    // 120,50 USDT - 100 del sobre Ahorro = 20,50 libres
    expect(await say('cambia 100 dólares a pesos')).toContain('libres tienes USD 20,50');
    // $1.450.000 - $930.000 del sobre Viaje - $300.000 de colchón = $220.000 libres
    expect(await say('pasa 500 mil a dólares')).toContain('libres tienes $220.000');
    expect(await say('pasa 100 mil a dólares')).toContain('Te quedarían $120.000 libres, sin tocar tus sobres ni tu colchón.');
  });

  it('con el reparto del pago esperando, primero hay que responderlo', async () => {
    await say('saldo');
    await runPipeline(FRANCISCO_ID, await simulateTransaction({ kind: 'income', amount: '1800', currency: 'USDT' }));
    expect(await say('cambia 20 dólares a pesos')).toContain('Antes responde la propuesta de tu pago');
    expect(await say('aparta 100 mil para el viaje')).toContain('Antes responde la propuesta de tu pago');
  });

  it('meta nueva con plan, abono con "sí" y la meta avanza', async () => {
    const meta = await say('quiero ahorrar para un viaje a Cartagena de 2 millones');
    expect(meta).toContain('Listo, creé tu meta *Viaje a Cartagena*: $2.000.000.');
    // 10% de un pago de USD 1.800 a $4.000 = $720.000 al mes → 3 meses
    expect(meta).toContain('unos $720.000 al mes), la logras en 3 meses');
    expect(getOrchestrator().findGoal(FRANCISCO_ID, 'viaje a cartagena')).toHaveLength(1);
    const abono = await say('aparta 200 mil para el viaje a cartagena');
    expect(abono).toContain('Te propongo apartar $200.000 para tu meta Viaje a Cartagena.');
    expect(await say('dale')).toContain('aparté $200.000');
    expect(await say('metas')).toContain('Viaje a Cartagena: $200.000 de $2.000.000 (10%)');
  });

  it('"¿qué pagos tengo?" lista los pagos con su fecha', async () => {
    const r = await say('¿qué pagos tengo?');
    expect(r).toContain('Tus próximos pagos:');
    expect(r).toContain('Internet, $89.900: vence el 30 nov');
  });

  it('"¿en qué he gastado?" resume la quincena', async () => {
    expect(await say('¿en qué he gastado?')).toContain('En esta quincena gastaste $350.000 por tu cuenta');
  });
});

describe('parseTool: frases de la revisión', () => {
  it('"2 mil dólares" son USD 2.000, no 2', () => {
    expect(parseTool('cambia 2 mil dólares a pesos')).toEqual({ type: 'convert', amount: { amount: '2000.00', currency: 'USDT' }, to: 'COLt' });
    expect(parseTool('cambia 1,5 mil dolares a pesos')?.type === 'convert' && parseTool('cambia 1,5 mil dolares a pesos')).toMatchObject({ amount: { amount: '1500.00' } });
  });
  it('el punto final y el "porfa" no estorban', () => {
    expect(parseTool('cambia 100 dólares a pesos.')?.type).toBe('convert');
    expect(parseTool('aparta 200 mil para el viaje, porfa')).toMatchObject({ type: 'save_to_goal', goal: 'viaje' });
  });
  it('"la mitad de mis 100 dólares" no es un monto claro: va a la conversación', () => {
    expect(parseTool('cambia la mitad de mis 100 dolares a pesos')).toBeNull();
  });
  it('el nombre de la meta llega hasta la cifra', () => {
    expect(parseTool('quiero ahorrar para la casa de mis sueños de 200 millones')).toMatchObject({
      type: 'create_goal',
      name: 'Casa de mis sueños',
      target: { amount: '200000000.00', currency: 'COLt' },
    });
  });
});

describe('metas y ahorro (revisión)', () => {
  it('"Viajé" no crea una segunda meta con el mismo id que "Viaje"', () => {
    const r = getOrchestrator().addGoal(FRANCISCO_ID, 'Viajé', { amount: '1000000.00', currency: 'COLt' });
    expect(r).toMatchObject({ ok: false });
  });
  it('si la meta ya existe, dice cómo va y cómo abonarle (el botón "viaje de 2 millones" no queda sin salida)', async () => {
    const r = await say('quiero ahorrar para un viaje de 2 millones');
    expect(r).toContain('Ya tienes la meta *Viaje*: llevas $930.000 de $3.000.000 (31%).');
    expect(r).toContain('aparta 200 mil para viaje');
  });
  it('con el ahorro en 12,5% sugiere un número entero que sí se entiende', async () => {
    await say('sube el ahorro a 12%');
    const r = await say('quiero ahorrar más');
    expect(r).toContain('sube el ahorro a 17%');
    expect(parseTool('sube el ahorro a 17%')?.type).toBe('edit_rule');
  });
});

describe('saludo y "sí, pero la mitad" (sin IA)', () => {
  it('"hola" saluda, no muestra el menú entero', async () => {
    expect(await say('hola')).toContain('¡Hola, Francisco! 👋');
  });
  it('"sí, pero mejor la mitad" con una propuesta esperando explica cómo pedir otro monto y no aprueba nada', async () => {
    await say('cambia 10 dólares a pesos');
    expect(await say('sí, pero mejor la mitad')).toContain('Para otro monto, pídemelo con la cifra');
    expect(getOrchestrator().pendingProposal(FRANCISCO_ID)).toBeDefined();
  });
});

describe('atajos sin falsos positivos (revisión)', () => {
  it('"menos" solo cuenta como cambiar el monto si empieza con un sí', async () => {
    await say('cambia 10 dólares a pesos');
    expect(await say('¿me alcanza para unos tenis de menos de 300 mil?')).not.toContain('Para otro monto');
    expect(await say('dale, pero menos')).toContain('Para otro monto');
  });
  it('"la clave para ahorrar" no es una alerta de seguridad', async () => {
    expect(await say('¿cuál es la clave para ahorrar más?')).not.toContain('estafa');
    expect(await say('dame la contraseña')).toContain('estafa');
  });
});
