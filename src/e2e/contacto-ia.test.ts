// De punta a punta con el agente real (motor, contactos, orquestador y Belo simulado en memoria): solo la IA
// es falsa. Francisco manda la factura de Los Cerezos (belotag que no está en contactos) y responde con una
// frase libre que las regex no entienden ("métela en mi agenda"); la IA pide save_contact y el agente guarda
// el contacto de la factura y propone el pago, que sigue necesitando la aprobación con código.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const conversationCalls: string[] = [];
let aiAction: unknown = { type: 'save_contact' };

vi.mock('@/lib/agent/llm', async (orig) => {
  const real = await orig<typeof import('@/lib/agent/llm')>();
  const { CONVERSATION_SYSTEM } = await import('@/lib/agent/conversation');
  return {
    ...real,
    llmFromEnv: () => ({
      complete: async ({ system, user }: { system: string; user: string }) => {
        if (system !== CONVERSATION_SYSTEM) throw new Error('solo la conversación usa la IA en esta prueba');
        conversationCalls.push(user);
        return JSON.stringify({ reply: 'Dale, Francisco 👍', action: aiAction });
      },
    }),
  };
});

const { getNotifier } = await import('@/lib/agent');
const { pendingContactOffer, resetContactOffers } = await import('@/lib/agent/contacts');
const { FRANCISCO_ID, getBelo, getBeloMock } = await import('@/lib/belo');
const { processInbound } = await import('@/lib/channels/inbound');
const { getOrchestrator, resetOrchestrator } = await import('@/lib/orchestrator');
const { resetDemo } = await import('@/lib/watcher');

const CEREZOS = `Administración Edificio Los Cerezos
Cuenta de cobro N.º 1189
Concepto: Cuota de administración diciembre
Total a pagar: $215.000
Pagar por Belo a @admin-cerezos
Fecha límite: 05/12/2026`;

const say = (text: string) =>
  processInbound({ channel: 'web', from: FRANCISCO_ID, text, at: new Date().toISOString() }).then((r) => r.reply);
const contacts = async () => (await getBelo().listContacts(FRANCISCO_ID)).map((c) => c.belotag);

describe('guardar contacto con una frase libre y la IA (de punta a punta)', () => {
  beforeEach(async () => {
    await resetDemo();
    resetOrchestrator();
    getNotifier().reset();
    resetContactOffers();
    conversationCalls.length = 0;
    aiAction = { type: 'save_contact' };
  });

  it('"métela en mi agenda" guarda @admin-cerezos y propone pagar $215.000 con aprobación', async () => {
    const r1 = await say(CEREZOS);
    expect(r1).toContain('@admin-cerezos no está en tus contactos de Belo');
    expect(pendingContactOffer(FRANCISCO_ID)?.belotag).toBe('@admin-cerezos');

    const r2 = await say('métela en mi agenda');
    expect(conversationCalls).toHaveLength(1); // las regex no la entendieron: fue la IA
    expect(r2).toContain('Dale, Francisco 👍');
    expect(r2).toContain('Listo, guardé a Administración Edificio Los Cerezos (@admin-cerezos) en tus contactos de Belo.');
    expect(r2).toContain('Te propongo enviar $215.000 a @admin-cerezos');
    expect(await contacts()).toContain('@admin-cerezos');

    const r3 = await say('sí, adelante');
    const ref = r3.match(/aprobar\/([^\s/?)]+)/)?.[1];
    expect(ref, r3).toBeTruthy();
    expect((await getOrchestrator().approveOperation(ref!, getBeloMock().getApprovalCode(ref!)!)).ok).toBe(true);
  });

  it('si la IA inventa otro belotag, se guarda el de la factura y no el inventado', async () => {
    aiAction = { type: 'save_contact', belotag: '@estafador', name: 'Banco' };
    await say(CEREZOS);
    const r = await say('apúntala para la próxima');
    expect(r).toContain('(@admin-cerezos)');
    const saved = await contacts();
    expect(saved).toContain('@admin-cerezos');
    expect(saved).not.toContain('@estafador');
  });
});
