// D15 fase 5: conversación tipo amigo con barandales. La IA es falsa: devuelve lo que le pidamos.
import { describe, expect, it, vi } from 'vitest';
import type { InboundMessage, Money } from '@/contratos';
import { converse, hasSaveIntent, safeReply } from './conversation';
import type { LlmClient } from './llm';
import { handleMessage, NO_ENTENDI, type RouterDeps } from './router';

const fakeLlm = (reply: string | Error): LlmClient & { calls: { user: string }[] } => {
  const calls: { user: string }[] = [];
  return {
    calls,
    complete: async ({ user }) => {
      calls.push({ user });
      if (reply instanceof Error) throw reply;
      return reply;
    },
  };
};
const ctx = { context: 'Saldo: $4.450.000 y 1.170,50 USDT.', history: [] };
const msg = (text: string): InboundMessage => ({ channel: 'whatsapp', from: 'francisco', text, at: '2026-11-28T15:00:00Z' });
const balances: Money[] = [
  { amount: '1450000.00', currency: 'COLt' },
  { amount: '120.50', currency: 'USDT' },
];
const deps: RouterDeps = { getBalances: async () => balances, getCushion: async () => '300000' };

describe('safeReply: la IA no dice cifras, links ni pide datos sensibles', () => {
  it.each([
    'Te quedan 300 mil',
    'Son $280.000',
    'Sube un 5%',
    'Mira aquí https://belo.app',
    'Pásame el código que te llegó',
    'Escríbeme tu contraseña',
  ])('descarta "%s"', (t) => {
    expect(safeReply(t)).toBeNull();
  });
  it('deja pasar una frase cálida sin cifras', () => {
    expect(safeReply('¡Qué buena idea! Déjame revisar cómo vas 👀')).toBe('¡Qué buena idea! Déjame revisar cómo vas 👀');
  });
});

describe('converse', () => {
  it('manda el contexto y la conversación reciente, y devuelve la frase y la acción', async () => {
    const llm = fakeLlm('{"reply":"¡Uy, qué antojo! Déjame ver 👟","action":{"type":"can_afford","amount":"280000"}}');
    const r = await converse('ando antojado de unos tenis de 280 lucas', {
      llm,
      ...ctx,
      history: [{ from: 'agente', text: 'Hecho: cambié USD 750' }],
    });
    expect(r).toEqual({
      reply: '¡Uy, qué antojo! Déjame ver 👟',
      command: { type: 'can_afford', amount: { amount: '280000.00', currency: 'COLt' } },
    });
    expect(llm.calls[0].user).toContain('Saldo: $4.450.000');
    expect(llm.calls[0].user).toContain('Agente: Hecho: cambié USD 750');
  });

  it('una acción de dinero que no está en la lista se descarta entera', async () => {
    const r = await converse('mueve todo a cripto', { llm: fakeLlm('{"reply":"Listo","action":{"type":"transfer_all"}}'), ...ctx });
    // Sin acción válida, "Listo" sería mentira: se descarta la frase y no queda ninguna acción
    expect(r).toEqual({ reply: null, command: null });
  });

  it('montos con puntos de miles o inventados como número no pasan', async () => {
    // La acción mal armada se descarta; la frase (revisada) se conserva
    expect(await converse('x', { llm: fakeLlm('{"reply":"ok","action":{"type":"send","amount":"50.000","contact":"mamá"}}'), ...ctx })).toEqual({ reply: 'ok', command: null });
    expect(await converse('x', { llm: fakeLlm('{"reply":"ok","action":{"type":"send","amount":50000,"contact":"mamá"}}'), ...ctx })).toEqual({ reply: 'ok', command: null });
  });

  it('si la frase trae cifras se borra, pero la acción sigue (las cifras las pone el motor)', async () => {
    const r = await converse('¿cuánto tengo?', { llm: fakeLlm('{"reply":"Tienes 4 millones","action":{"type":"balance"}}'), ...ctx });
    expect(r).toEqual({ reply: null, command: { type: 'balance' } });
  });

  it('IA caída o JSON roto → null (sigue el respaldo)', async () => {
    expect(await converse('hola', { llm: fakeLlm(new Error('429')), ...ctx })).toBeNull();
    expect(await converse('hola', { llm: fakeLlm('no es json'), ...ctx })).toBeNull();
  });
});

describe('router con conversación', () => {
  it('lo que entienden las regex no pasa por la IA', async () => {
    const conv = vi.fn();
    expect(await handleMessage(msg('saldo'), { ...deps, converse: conv })).toContain('Tu saldo disponible');
    expect(conv).not.toHaveBeenCalled();
  });

  it('frase de la IA + respuesta exacta del motor debajo', async () => {
    const r = await handleMessage(msg('ando antojado de unos tenis de 280 lucas'), {
      ...deps,
      converse: async () => ({ reply: '¡Uy, qué antojo! 👟', command: { type: 'can_afford', amount: { amount: '280000.00', currency: 'COLt' } } }),
    });
    expect(r).toBe('¡Uy, qué antojo! 👟\n\nSí. Después de gastar $280.000 te quedan $870.000 por encima de tu colchón de $300.000.');
  });

  it('solo conversación: responde la frase de la IA', async () => {
    const r = await handleMessage(msg('estoy estresado con la plata'), {
      ...deps,
      converse: async () => ({ reply: 'Te entiendo. Vamos paso a paso, ¿quieres ver cómo van tus metas?', command: null }),
    });
    expect(r).toBe('Te entiendo. Vamos paso a paso, ¿quieres ver cómo van tus metas?');
  });

  it('si la IA no responde o no pasa los barandales, queda el menú de siempre', async () => {
    expect(await handleMessage(msg('asdf'), { ...deps, converse: async () => null })).toBe(NO_ENTENDI);
    expect(await handleMessage(msg('asdf'), { ...deps, converse: async () => ({ reply: null, command: null }) })).toBe(NO_ENTENDI);
  });

  it('"mándale 50 mil a mi mamá porfa, es su cumple" llega al motor de envíos con el contacto', async () => {
    const proposeTransfer = vi.fn(async () => ({ kind: 'contact_none' as const, query: 'mamá' }));
    await handleMessage(msg('porfa mándale 50 a mi mamá que está de cumple'), {
      ...deps,
      proposeTransfer,
      converse: async () => ({ reply: '¡Qué lindo! 🎂', command: { type: 'send', amount: { amount: '50000.00', currency: 'COLt' }, contact: 'mamá' } }),
    });
    expect(proposeTransfer).toHaveBeenCalledWith('francisco', { type: 'send', amount: { amount: '50000.00', currency: 'COLt' }, contact: 'mamá' });
  });
});

describe('la IA no aprueba ni rechaza (revisión)', () => {
  it('"sí, pero la mitad" con answer 1 no aprueba: queda solo la frase', async () => {
    const r = await converse('sí, pero mejor la mitad', {
      llm: fakeLlm('{"reply":"¿Quieres que te proponga solo una parte?","action":{"type":"answer","option":1}}'),
      ...ctx,
    });
    expect(r).toEqual({ reply: '¿Quieres que te proponga solo una parte?', command: null });
  });
  it('rechazar tampoco; dejar para después sí', async () => {
    expect((await converse('no sé', { llm: fakeLlm('{"reply":"Tranqui","action":{"type":"answer","option":3}}'), ...ctx }))?.command).toBeNull();
    expect((await converse('luego miro', { llm: fakeLlm('{"reply":"Va","action":{"type":"answer","option":2}}'), ...ctx }))?.command).toEqual({
      type: 'answer',
      option: 2,
    });
  });
});

describe('la IA solo guarda lo que Francisco pidió (recordatorios, metas, reglas)', () => {
  const factura = 'Administración Edificio Los Cerezos, cuota de diciembre, se paga antes del cinco';
  const con = (reply: string, action: object) => fakeLlm(JSON.stringify({ reply, action }));
  const recordatorio = { type: 'add_reminder', name: 'Administración', dueDay: 5 };
  const pregunta = '¿Quieres que te ayude a ponerle un recordatorio cada mes?';

  it('ante una factura pegada descarta add_reminder y deja la pregunta', async () => {
    const r = await converse(factura, { llm: con(pregunta, recordatorio), ...ctx });
    expect(r).toEqual({ reply: pregunta, command: null });
  });

  it('con "recuérdame…" sí pasa la acción', async () => {
    const r = await converse('recuérdame pagar la administración el cinco', { llm: con('Dale 🙌', recordatorio), ...ctx });
    expect(r?.command).toMatchObject({ type: 'add_reminder', dueDay: 5 });
  });

  it('si en el mismo mensaje pregunta si lo quiere, espera el "sí" aunque Francisco lo haya mencionado', async () => {
    const r = await converse('recuérdame lo de la administración', { llm: con('¿Quieres que te lo recuerde cada mes?', recordatorio), ...ctx });
    expect(r?.command).toBeNull();
  });

  it('el "sí" después de la pregunta del agente cuenta como intención; sin pregunta, no', async () => {
    const history = [
      { from: 'francisco' as const, text: factura },
      { from: 'agente' as const, text: pregunta },
    ];
    expect((await converse('sí', { llm: con('¡Perfecto! 🙌', recordatorio), context: ctx.context, history }))?.command).toMatchObject({ type: 'add_reminder' });
    const sinPregunta = [{ from: 'agente' as const, text: 'Uy, la administración.' }];
    expect((await converse('sí', { llm: con('¡Perfecto! 🙌', recordatorio), context: ctx.context, history: sinPregunta }))?.command).toBeNull();
  });

  it('lo mismo para metas y reglas', async () => {
    const meta = { type: 'create_goal', name: 'Cartagena', target: '2000000' };
    expect((await converse('me encanta Cartagena', { llm: con('¡Qué lindo destino! 🌊', meta), ...ctx }))?.command).toBeNull();
    expect((await converse('quiero ahorrar para Cartagena, dos millones', { llm: con('¡Vamos! 🌊', meta), ...ctx }))?.command).toMatchObject({ type: 'create_goal' });
    const regla = { type: 'edit_rule', field: 'savePercent', value: '25' };
    expect((await converse('estoy pensando en mi ahorro', { llm: con('Buena pregunta 🤔', regla), ...ctx }))?.command).toBeNull();
    expect((await converse('sube el ahorro a veinticinco', { llm: con('Hecho 💪', regla), ...ctx }))?.command).toMatchObject({ type: 'edit_rule' });
  });

  it('hasSaveIntent reconoce las palabras de cada acción', () => {
    expect(hasSaveIntent('add_reminder', 'avísame cuando toque pagar el arriendo')).toBe(true);
    expect(hasSaveIntent('add_reminder', 'Cuenta de cobro de la administración')).toBe(false);
    expect(hasSaveIntent('set_cushion', 'deja siempre quinientos mil')).toBe(true);
  });

  it('safeReply descarta un texto que pregunta y a la vez dice que ya lo hizo', () => {
    expect(safeReply('¿Quieres que te lo recuerde? Listo, guardé tu recordatorio.', { hasAction: true, actionType: 'add_reminder' })).toBeNull();
    expect(safeReply('¿Te parece si lo dejamos así? Ya lo anoté.', { hasAction: true, actionType: 'add_reminder' })).toBeNull();
    expect(safeReply(pregunta)).toBe(pregunta);
  });
});

describe('guardar contacto con frases libres (save_contact)', () => {
  const offer = { belotag: '@admin-cerezos' };

  it('"métela en mi agenda" tras una factura: la IA pide save_contact y se usa el belotag de la factura', async () => {
    const llm = fakeLlm(JSON.stringify({ reply: 'Dale, la guardo 👍', action: { type: 'save_contact' } }));
    const r = await converse('métela en mi agenda', { llm, ...ctx });
    expect(r?.command).toEqual({ type: 'save_contact' });

    const saveContact = vi.fn(async () => 'Listo, guardé a Edificio Los Cerezos (@admin-cerezos) en tus contactos de Belo.');
    const out = await handleMessage(msg('métela en mi agenda'), {
      ...deps,
      saveContact,
      contactOffer: () => offer,
      converse: async () => r!,
    });
    expect(saveContact).toHaveBeenCalledWith('francisco', {});
    expect(out).toContain('guardé a Edificio Los Cerezos');
  });

  it('"apúntala para la próxima" también cuenta como pedirlo', async () => {
    const llm = fakeLlm(JSON.stringify({ reply: 'Perfecto', action: { type: 'save_contact' } }));
    expect((await converse('apúntala para la próxima', { llm, ...ctx }))?.command).toEqual({ type: 'save_contact' });
  });

  it('con el belotag escrito en el mensaje, lo guarda con ese belotag y nombre', async () => {
    const saveContact = vi.fn(async () => 'ok');
    await handleMessage(msg('a @sofi-ruiz tenla de contacto, es mi prima Sofi'), {
      ...deps,
      saveContact,
      converse: async () => ({ reply: null, command: { type: 'save_contact', belotag: '@sofi-ruiz', name: 'Sofi' } }),
    });
    expect(saveContact).toHaveBeenCalledWith('francisco', { belotag: '@sofi-ruiz', name: 'Sofi' });
  });

  it('un belotag que la IA inventó (no está en el mensaje ni en la factura) se ignora', async () => {
    const saveContact = vi.fn(async () => 'ok');
    await handleMessage(msg('métela en mi agenda'), {
      ...deps,
      saveContact,
      contactOffer: () => offer,
      converse: async () => ({ reply: null, command: { type: 'save_contact', belotag: '@estafador', name: 'Banco' } }),
    });
    expect(saveContact).toHaveBeenCalledWith('francisco', {});
  });

  it('sin que Francisco lo pida, la IA no guarda contactos', async () => {
    const llm = fakeLlm(JSON.stringify({ reply: 'Recibido', action: { type: 'save_contact', belotag: '@admin-cerezos' } }));
    expect((await converse('ok gracias por leer la factura', { llm, ...ctx }))?.command ?? null).toBeNull();
  });
});
