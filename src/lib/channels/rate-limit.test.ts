// Límite de mensajes del chat web.
import { describe, expect, it } from 'vitest';
import { clientKey, RateLimiter } from './rate-limit';

describe('RateLimiter', () => {
  it('deja pasar hasta el límite y frena el siguiente en la misma ventana', () => {
    let t = 0;
    const rl = new RateLimiter(3, 60_000, () => t);
    expect([rl.take('a'), rl.take('a'), rl.take('a'), rl.take('a')]).toEqual([true, true, true, false]);
    t = 59_999;
    expect(rl.take('a')).toBe(false);
  });

  it('al pasar la ventana vuelve a dejar pasar', () => {
    let t = 0;
    const rl = new RateLimiter(1, 60_000, () => t);
    expect(rl.take('a')).toBe(true);
    expect(rl.take('a')).toBe(false);
    t = 60_000;
    expect(rl.take('a')).toBe(true);
  });

  it('cada llave cuenta aparte', () => {
    const rl = new RateLimiter(1, 60_000, () => 0);
    expect(rl.take('a')).toBe(true);
    expect(rl.take('b')).toBe(true);
    expect(rl.take('a')).toBe(false);
  });
});

describe('clientKey', () => {
  const req = (headers: Record<string, string>) => new Request('http://x/api/chat', { method: 'POST', headers });

  it('usa la cookie de sesión de la demo', () => {
    expect(clientKey(req({ cookie: 'otra=1; demo_session=abc-123', 'x-forwarded-for': '1.2.3.4' }), 'demo_session')).toBe('s:abc-123');
  });
  it('sin cookie usa la primera IP', () => {
    expect(clientKey(req({ 'x-forwarded-for': '1.2.3.4, 10.0.0.1' }), 'demo_session')).toBe('ip:1.2.3.4');
  });
  it('sin nada, una llave común', () => {
    expect(clientKey(req({}), 'demo_session')).toBe('anon');
  });
});
