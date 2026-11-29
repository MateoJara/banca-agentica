// #21 y #22 en el chat: "saldo", "metas" y "¿me alcanza?" tienen en cuenta lo apartado en sobres.
import { beforeEach, describe, expect, it } from 'vitest';
import { FRANCISCO_ID } from '@/lib/belo';
import { replyTo } from '@/lib/agent';
import { resetDemo, simulateTransaction } from '@/app/panel/demo';

const say = (text: string) => replyTo({ channel: 'web', from: FRANCISCO_ID, text, at: '2026-11-28T09:00:00-05:00' });

describe('sobres en el chat (#21, #22)', () => {
  beforeEach(async () => {
    await resetDemo();
  });

  it('"saldo" dice cuánto está en sobres y cuánto está libre', async () => {
    const r = await say('saldo');
    expect(r).toContain('Pesos: $1.450.000 ($930.000 en tus sobres · $520.000 libres)');
    expect(r).toContain('Dólares digitales: 120,50 USDT (100,00 USDT en tus sobres · 20,50 USDT libres)');
  });

  it('"metas" no muestra plata que ya se gastó, y lo dice', async () => {
    await simulateTransaction({ kind: 'expense', amount: '1200000', description: 'Compra grande' });
    const r = await say('metas');
    expect(r).toContain('Viaje: $250.000 de $3.000.000 (8%). Gastaste $680.000 de lo que tenías apartado aquí');
    expect(r).not.toContain('$930.000 de $3.000.000');
  });

  it('"¿me alcanza?" avisa cuando el gasto toca plata de los sobres', async () => {
    const r = await say('¿me alcanza para 1 millón?');
    expect(r).toContain('te quedan $150.000 por encima de tu colchón de $300.000');
    expect(r).toContain('Ojo: $930.000 de tus pesos están apartados en tus sobres; si lo pagas, usas $480.000 de ahí.');
  });

  it('"¿me alcanza?" no avisa si lo que queda todavía cubre los sobres', async () => {
    const r = await say('¿me alcanza para 500 mil?');
    expect(r).toBe('Sí. Después de gastar $500.000 te quedan $650.000 por encima de tu colchón de $300.000.');
  });

  it('"¿me alcanza?" sin tocar los sobres responde igual que antes', async () => {
    const r = await say('¿me alcanza para 100 mil?');
    expect(r).toBe('Sí. Después de gastar $100.000 te quedan $1.050.000 por encima de tu colchón de $300.000.');
  });
});
