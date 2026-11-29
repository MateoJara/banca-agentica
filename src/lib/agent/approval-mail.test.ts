// Código de aprobación por correo para el Francisco de WhatsApp (fila "francisco").
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getNotifier } from '@/lib/agent';
import { getBeloMock, FRANCISCO_ID } from '@/lib/belo';
import { processInbound } from '@/lib/channels/inbound';
import { getOrchestrator, resetOrchestrator } from '@/lib/orchestrator';
import { resetDemo } from '@/lib/watcher';
import {
  approvalMailConfig,
  approvalMailStatus,
  mailApprovalCode,
  maskEmail,
  resetApprovalMail,
} from './approval-mail';

// La fila de la demo en la que corre cada prueba (por defecto, la de WhatsApp)
const row = vi.hoisted(() => ({ key: 'francisco' }));
vi.mock('@/lib/db/demo-state', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/db/demo-state')>()),
  currentDemoKey: () => row.key,
}));

const ENV = { APPROVAL_MAIL_URL: 'https://script.google.com/macros/s/X/exec', CORREO_WEBHOOK_SECRET: 'clave', APPROVAL_EMAIL_TO: 'francisco.demo@correo.test' };
const okFetch = () => vi.fn(async (_url: string, _init?: RequestInit) => new Response('ok', { status: 200 }));

beforeEach(() => {
  row.key = 'francisco';
  resetApprovalMail();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('configuración', () => {
  it('necesita la URL https del script, la clave y el destinatario', () => {
    expect(approvalMailConfig(ENV)).toEqual({ url: ENV.APPROVAL_MAIL_URL, token: 'clave', to: ENV.APPROVAL_EMAIL_TO });
    expect(approvalMailConfig({ ...ENV, APPROVAL_EMAIL_TO: '' })).toBeNull();
    expect(approvalMailConfig({ ...ENV, APPROVAL_MAIL_URL: 'http://inseguro' })).toBeNull();
    expect(approvalMailConfig({})).toBeNull();
  });
  it('oculta la dirección', () => {
    expect(maskEmail('francisco.demo@gmail.com')).toBe('fr***@gmail.com');
  });
});

describe('mailApprovalCode', () => {
  it('Francisco de WhatsApp: manda el código con la clave en el cuerpo y lo marca enviado', async () => {
    const f = okFetch();
    expect(await mailApprovalCode({ ref: 'R1', code: '123456', what: '$50.000 a @mama' }, ENV, f as unknown as typeof fetch)).toBe('sent');
    const body = JSON.parse(String(f.mock.calls[0][1]?.body));
    expect(body).toMatchObject({ token: 'clave', to: ENV.APPROVAL_EMAIL_TO });
    expect(body.subject).toContain('123456');
    expect(body.body).toContain('Tu código de aprobación es 123456');
    expect(body.body).toContain('nunca te lo va a pedir');
    expect(approvalMailStatus('R1')).toBe('sent');
  });

  it('sesión propia del navegador (jurado): no manda nada, el código se ve en pantalla', async () => {
    row.key = 's:1234';
    const f = okFetch();
    expect(await mailApprovalCode({ ref: 'R2', code: '1', what: 'x' }, ENV, f as unknown as typeof fetch)).toBeNull();
    expect(f).not.toHaveBeenCalled();
    expect(approvalMailStatus('R2')).toBeUndefined();
  });

  it('sin configuración no hace nada', async () => {
    const f = okFetch();
    expect(await mailApprovalCode({ ref: 'R3', code: '1', what: 'x' }, {}, f as unknown as typeof fetch)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });

  it('si el script responde error o no contesta, queda como fallido (y /aprobar muestra el código)', async () => {
    const bad = vi.fn(async () => new Response('error: no autorizado', { status: 200 }));
    expect(await mailApprovalCode({ ref: 'R4', code: '1', what: 'x' }, ENV, bad as unknown as typeof fetch)).toBe('failed');
    const down = vi.fn(async () => Promise.reject(new Error('timeout')));
    expect(await mailApprovalCode({ ref: 'R5', code: '1', what: 'x' }, ENV, down as unknown as typeof fetch)).toBe('failed');
  });
});

describe('flujo: "mándale…" → "dale" → el código llega al correo', () => {
  beforeEach(async () => {
    await resetDemo();
    resetOrchestrator();
    getNotifier().reset();
  });
  const say = (text: string) =>
    processInbound({ channel: 'whatsapp', from: FRANCISCO_ID, text, at: new Date().toISOString() }).then((r) => r.reply);

  it('con el correo configurado, el chat dice a dónde llegó y el correo lleva el código de Belo', async () => {
    for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v);
    const f = okFetch();
    vi.stubGlobal('fetch', f);
    await say('mándale 50 mil a mamá');
    const r = await say('dale');
    expect(r).toContain('Te mandé el código de aprobación a fr***@correo.test.');

    const ref = getOrchestrator().latestProposal(FRANCISCO_ID) && r.match(/aprobar\/([^\s/?]+)/)?.[1];
    expect(ref).toBeTruthy();
    const body = JSON.parse(String(f.mock.calls[0][1]?.body));
    expect(body.body).toContain(getBeloMock().getApprovalCode(ref!)!);
    expect(body.body).toContain('$50.000 a @mama-francisco');
    expect(approvalMailStatus(ref!)).toBe('sent');
  });

  it('sin configurar, el chat queda igual que antes', async () => {
    const f = okFetch();
    vi.stubGlobal('fetch', f);
    await say('mándale 50 mil a mamá');
    expect(await say('dale')).not.toContain('Te mandé el código');
    expect(f).not.toHaveBeenCalled();
  });
});
