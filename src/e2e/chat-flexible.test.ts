// D33: el chat entiende pedidos más naturales del historial y se puede vaciar con una frase o con el botón.
import { beforeEach, describe, expect, it } from 'vitest';
import { resetDemo } from '@/app/panel/demo';
import { DELETE } from '@/app/api/chat/route';
import { getNotifier } from '@/lib/agent';
import { isClearChat } from '@/lib/agent/clear-chat';
import { parseHistoryQuery } from '@/lib/agent/history-chat';
import { FRANCISCO_ID } from '@/lib/belo';
import { processInbound } from '@/lib/channels/inbound';
import { memoryStorage, withDemoState } from '@/lib/db/demo-state';
import { getOrchestrator } from '@/lib/orchestrator';

describe('historial con frases libres (sin IA)', () => {
  it.each([
    ['dame la lista de usuarios y movimientos pasados', { kind: 'people', direction: 'both' }],
    ['muéstrame con qué personas he tenido movimientos', { kind: 'people', direction: 'both' }],
    ['quiero ver de quién he recibido plata', { kind: 'people', direction: 'received' }],
    ['quiénes me han enviado dinero', { kind: 'people', direction: 'received' }],
    ['a qué personas les he enviado plata', { kind: 'people', direction: 'sent' }],
    ['consultar historial', { kind: 'all' }],
    ['muéstrame mis transacciones', { kind: 'all' }],
    ['quiero ver mis últimas transferencias', { kind: 'all' }],
    ['qué movimientos hiciste por mí', { kind: 'agent' }],
    ['¿cuánto le he enviado a mamá?', { kind: 'to', who: 'mamá' }],
  ])('"%s"', (text, expected) => {
    expect(parseHistoryQuery(text)).toEqual(expected);
  });

  it.each([
    '¿qué pagos tengo?', // recordatorios
    '¿en qué he gastado?', // gastos de la quincena
    'mándale 50 mil a mamá',
    'borra el historial del chat', // eso es vaciar el chat
    'mis contactos',
    'resumen',
    'cuánto tengo',
  ])('"%s" no es una consulta del historial', (text) => {
    expect(parseHistoryQuery(text)).toBeNull();
  });
});

describe('vaciar el chat', () => {
  it.each([
    'vaciar chat',
    'Elimina el chat que tenemos',
    'borra la conversación',
    'límpiame los mensajes',
    'quiero borrar el historial del chat',
    'empecemos de cero',
    'nuevo chat',
  ])('"%s" vacía el chat', (text) => {
    expect(isClearChat(text)).toBe(true);
  });

  it.each(['borra la meta Moto', 'borra a @sofi de mis contactos', 'borra el recordatorio de Netflix', 'reinicia la demo', 'mis movimientos'])(
    '"%s" no vacía el chat',
    (text) => {
      expect(isClearChat(text)).toBe(false);
    },
  );

  const storage = memoryStorage();
  const paso = <T,>(fn: () => Promise<T>) => withDemoState(fn, storage);
  const escribe = (text: string) =>
    paso(async () => (await processInbound({ channel: 'web', from: FRANCISCO_ID, text, at: new Date().toISOString() })).reply);
  const mensajes = () => paso(async () => getNotifier().list(FRANCISCO_ID));

  beforeEach(() => paso(resetDemo));

  it('con una frase: quedan solo la confirmación y la plata y las propuestas siguen igual', async () => {
    await escribe('mándale 50 mil a mamá');
    await escribe('saldo');
    expect((await mensajes()).length).toBeGreaterThan(3);
    const r = await escribe('elimina el chat que tenemos');
    expect(r).toContain('Listo, vacié la conversación.');
    const quedan = await mensajes();
    expect(quedan).toHaveLength(1);
    expect(quedan[0]).toMatchObject({ from: 'agente', id: 1 });
    // La propuesta de mamá sigue esperando
    expect(await paso(async () => getOrchestrator().pendingProposal(FRANCISCO_ID)?.amount.amount)).toBe('50000.00');
  });

  it('con el botón (DELETE /api/chat): el chat queda vacío', async () => {
    await escribe('saldo');
    const res = await paso(() => DELETE(new Request('http://x/api/chat', { method: 'DELETE' })));
    expect(res.status).toBe(200);
    expect(await mensajes()).toHaveLength(0);
  });
});
