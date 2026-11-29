// Una Laura por sesión (D16): dos navegadores no comparten saldos, chat, propuestas ni Reiniciar.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

// La cookie de la "petición" actual: cada prueba elige con qué sesión habla
let currentCookie: string | undefined;
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (name === 'demo_session' && currentCookie ? { name, value: currentCookie } : undefined),
  }),
}));

const { withDemoState } = await import('./demo-state');
const { demoKeyFor, isDemoSessionId, DEMO_SESSION_COOKIE } = await import('./demo-session');
const { middleware } = await import('@/middleware');
const { getBeloMock, LAURA_ID } = await import('@/lib/belo');
const { getNotifier } = await import('@/lib/agent');
const { simulateTransaction } = await import('@/lib/watcher');
const { resetDemo } = await import('@/app/panel/demo');

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

const as = <T>(session: string | undefined, fn: () => Promise<T>) => {
  currentCookie = session;
  return withDemoState(fn);
};
const colt = async () => (await getBeloMock().getBalances(LAURA_ID)).find((b) => b.currency === 'COLt')!.available;

describe('una Laura por sesión (D16)', () => {
  beforeEach(() => {
    delete (globalThis as Record<string, unknown>).localDemoStorage;
    delete process.env.DEMO_PER_SESSION;
  });

  it('un gasto en una sesión no cambia el saldo de otra', async () => {
    await as(A, () => simulateTransaction({ kind: 'expense', amount: '45000' }));
    expect(await as(A, colt)).toBe('1405000.00');
    expect(await as(B, colt)).toBe('1450000.00');
  });

  it('cada sesión tiene su propio chat', async () => {
    await as(A, () => getNotifier().notify(LAURA_ID, 'Mensaje de la sesión A'));
    expect((await as(A, async () => getNotifier().list(LAURA_ID))).map((m) => m.text)).toContain('Mensaje de la sesión A');
    expect(await as(B, async () => getNotifier().list(LAURA_ID))).toHaveLength(0);
  });

  it('Reiniciar en una sesión no toca la otra', async () => {
    await as(A, () => simulateTransaction({ kind: 'expense', amount: '45000' }));
    await as(B, () => simulateTransaction({ kind: 'expense', amount: '10000' }));
    await as(A, resetDemo);
    expect(await as(A, colt)).toBe('1450000.00');
    expect(await as(B, colt)).toBe('1440000.00');
  });

  it('una cookie inválida no abre una sesión nueva', () => {
    expect(isDemoSessionId('no-es-un-uuid')).toBe(false);
    expect(isDemoSessionId(A)).toBe(true);
    expect(demoKeyFor(A)).toBe(`s:${A}`);
  });
});

describe('middleware de sesión', () => {
  it('le da una sesión nueva a quien no tiene', () => {
    const res = middleware(new NextRequest('http://localhost/chat'));
    const set = res.cookies.get(DEMO_SESSION_COOKIE);
    expect(isDemoSessionId(set?.value)).toBe(true);
    expect(set?.httpOnly).toBe(true);
  });

  it('?modo=grabacion pone el navegador en la Laura de WhatsApp, y ?modo=propia lo saca', () => {
    const toRecording = middleware(
      new NextRequest('http://localhost/panel?modo=grabacion', { headers: { cookie: `${DEMO_SESSION_COOKIE}=${A}` } }),
    );
    expect(toRecording.cookies.get(DEMO_SESSION_COOKIE)?.value).toBe('laura');
    expect(demoKeyFor('laura')).toBe('laura');

    const back = middleware(
      new NextRequest('http://localhost/panel?modo=propia', { headers: { cookie: `${DEMO_SESSION_COOKIE}=laura` } }),
    );
    const id = back.cookies.get(DEMO_SESSION_COOKIE)?.value;
    expect(isDemoSessionId(id) && id !== 'laura').toBe(true);
  });

  it('en modo grabación comparte estado con la fila de siempre', async () => {
    await as('laura', () => simulateTransaction({ kind: 'expense', amount: '45000' }));
    expect(await as('laura', colt)).toBe('1405000.00');
    expect(await as(B, colt)).toBe('1450000.00');
  });

  it('respeta la sesión que ya tiene', () => {
    const req = new NextRequest('http://localhost/chat', { headers: { cookie: `${DEMO_SESSION_COOKIE}=${A}` } });
    expect(middleware(req).cookies.get(DEMO_SESSION_COOKIE)).toBeUndefined();
  });
});
