// /api/salud: qué reporta, que nunca muestra una llave y que la consulta a la base no se cuelga.
import { describe, expect, it } from 'vitest';
import { checkDb, healthReport } from './health';

const prod = {
  VERCEL_GIT_COMMIT_SHA: 'd3c169a0123456789',
  LLM_PROVIDER: 'gemini',
  GEMINI_API_KEY: 'llave-secreta-de-prueba',
  WHATSAPP_PROVIDER: 'meta',
  META_WA_TOKEN: 'token-secreto-de-prueba',
  META_WA_PHONE_NUMBER_ID: '123',
  META_APP_SECRET: 'secreto',
  META_WEBHOOK_VERIFY_TOKEN: 'verificador-secreto',
  BELO_MCP_TOKEN: 'clave-secreta-de-prueba',
  DEMO_PER_SESSION: '1',
};

describe('healthReport', () => {
  it('en local sin nada: todo simulado y sin configurar', () => {
    expect(healthReport({}, 'sin configurar')).toEqual({
      ok: true,
      version: 'local',
      baseDeDatos: 'sin configurar',
      ia: 'sin configurar',
      whatsapp: 'sin configurar',
      belo: 'simulado',
      unFranciscoPorSesion: true,
    });
  });

  it('en producción: versión corta, IA y base de datos', () => {
    expect(healthReport(prod, 'ok')).toMatchObject({ ok: true, version: 'd3c169a', baseDeDatos: 'ok', ia: 'configurada', whatsapp: 'meta', unFranciscoPorSesion: true });
  });

  it('WhatsApp: Meta incompleto no cuenta; Twilio por defecto', () => {
    expect(healthReport({ ...prod, META_WA_TOKEN: '' }, 'ok').whatsapp).toBe('sin configurar');
    const twilio = { TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't', TWILIO_WHATSAPP_FROM: 'whatsapp:+1' };
    expect(healthReport(twilio, 'ok').whatsapp).toBe('twilio');
  });

  it('si la base no responde, ok es false', () => {
    expect(healthReport(prod, 'error').ok).toBe(false);
  });

  it('con Supabase y sin DEMO_PER_SESSION todos comparten la mismo Francisco', () => {
    expect(healthReport({ ...prod, DEMO_PER_SESSION: undefined }, 'ok').unFranciscoPorSesion).toBe(false);
  });

  it('nunca muestra una llave ni dice si /api/belo-mcp tiene token', () => {
    const text = JSON.stringify(healthReport(prod, 'ok'));
    for (const secret of ['llave-secreta', 'token-secreto', 'clave-secreta', 'secreto', 'verificador']) expect(text).not.toContain(secret);
    expect(text.toLowerCase()).not.toContain('mcp_token');
    expect(text.toLowerCase()).not.toContain('token');
  });
});

describe('checkDb', () => {
  it('sin base configurada', async () => {
    expect(await checkDb(null)).toBe('sin configurar');
  });
  it('responde bien', async () => {
    expect(await checkDb(async () => ({ error: null }))).toBe('ok');
  });
  it('responde con error', async () => {
    expect(await checkDb(async () => ({ error: { message: 'x' } }))).toBe('error');
  });
  it('lanza', async () => {
    expect(await checkDb(async () => Promise.reject(new Error('sin red')))).toBe('error');
  });
  it('se cuelga: corta en el plazo', async () => {
    expect(await checkDb(() => new Promise(() => undefined), 50)).toBe('error');
  });
});
