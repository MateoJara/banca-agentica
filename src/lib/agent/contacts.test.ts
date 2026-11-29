// Guardar contactos desde el chat y pagar la factura de un belotag que no estaba en contactos.
import { beforeEach, describe, expect, it } from 'vitest';
import type { InboundMessage } from '@/contratos';
import { getNotifier } from '@/lib/agent';
import { FRANCISCO_ID, getBelo, getBeloMock } from '@/lib/belo';
import { processInbound } from '@/lib/channels/inbound';
import { getOrchestrator, resetOrchestrator } from '@/lib/orchestrator';
import { resetDemo } from '@/lib/watcher';
import { parseSaveContact, pendingContactOffer, resetContactOffers } from './contacts';

describe('parseSaveContact', () => {
  it.each([
    ['guardar contacto', {}],
    ['Guárdalo', {}],
    ['sí, guárdalo', {}],
    ['guarda el contacto', {}],
    ['Guarda en contactos a @admin-cerezos', { belotag: '@admin-cerezos' }],
    ['guarda a @Admin-Cerezos como Edificio Los Cerezos', { belotag: '@admin-cerezos', name: 'Edificio Los Cerezos' }],
    ['agrega a @sofi2 como Sofi del trabajo.', { belotag: '@sofi2', name: 'Sofi del trabajo' }],
    ['añade el contacto @gym-fit', { belotag: '@gym-fit' }],
  ])('"%s"', (text, expected) => {
    expect(parseSaveContact(text)).toEqual(expected);
  });

  it.each(['mándale 50 mil a @sofi', 'saldo', 'guarda 50 mil para el viaje', '¿quién es @sofi?', ''])('"%s" no es guardar contacto', (t) => {
    expect(parseSaveContact(t)).toBeNull();
  });
});

const CEREZOS = `Administración Edificio Los Cerezos
Cuenta de cobro N.º 1201
Concepto: Cuota de administración diciembre
Total a pagar: $215.000
Pagar por Belo a @admin-cerezos
Fecha límite: 05/12/2026`;

const say = (text: string, channel: InboundMessage['channel'] = 'whatsapp') =>
  processInbound({ channel, from: FRANCISCO_ID, text, at: new Date().toISOString() }).then((r) => r.reply);

const contacts = async () => (await getBelo().listContacts(FRANCISCO_ID)).map((c) => `${c.name} ${c.belotag}`);

describe('factura de un belotag que no está en contactos', () => {
  beforeEach(async () => {
    await resetDemo();
    resetOrchestrator();
    getNotifier().reset();
    resetContactOffers();
  });

  it('ofrece guardarlo; "guardar contacto" lo guarda con el nombre del emisor y propone el pago', async () => {
    const r = await say(CEREZOS);
    expect(r).toContain('Leí la cuenta de cobro de Administración Edificio Los Cerezos: $215.000 a @admin-cerezos');
    expect(r).toContain('@admin-cerezos no está en tus contactos de Belo');
    expect(r).toContain('*guardar contacto*');
    expect(r).not.toContain('No encontré');
    expect(getOrchestrator().pendingProposal(FRANCISCO_ID)).toBeUndefined();

    const r2 = await say('guardar contacto');
    expect(r2).toContain('Listo, guardé a Administración Edificio Los Cerezos (@admin-cerezos) en tus contactos de Belo.');
    expect(r2).toContain('Te propongo enviar $215.000 a @admin-cerezos');
    expect(await contacts()).toContain('Administración Edificio Los Cerezos @admin-cerezos');
    expect(pendingContactOffer(FRANCISCO_ID)).toBeUndefined();

    // Sigue el flujo de siempre: "dale" → link de aprobación con código
    const r3 = await say('dale');
    const ref = r3.match(/aprobar\/([^\s/?]+)/)?.[1];
    expect(ref, r3).toBeTruthy();
    expect(getOrchestrator().latestProposal(FRANCISCO_ID)!.status).toBe('awaiting_approval');
    expect((await getOrchestrator().approveOperation(ref!, getBeloMock().getApprovalCode(ref!)!)).ok).toBe(true);
  });

  it('con alertas (otro belotag) no ofrece guardar ni pagar', async () => {
    const r = await say(`Administración Edificio Los Cerezos
Cuenta de cobro N.º 1188
Valor: $210.000
Nuevo belotag para pagos: @cerezos-pagos2
Pagar antes del 5 de diciembre`);
    expect(r).toContain('@cerezos-pagos2');
    expect(r).not.toContain('guardar contacto');
    expect(pendingContactOffer(FRANCISCO_ID)).toBeUndefined();
  });

  it('una factura de un contacto que ya existe se paga como antes', async () => {
    const r = await say(`Conexión Hogar
Cuenta de cobro N.º 2026-11
Concepto: Internet hogar noviembre
Total a pagar: $89.900
Pagar por Belo a @conexion-hogar
Fecha límite: 30/11/2026`);
    expect(r).toContain('Te propongo enviar $89.900 a @conexion-hogar');
    expect(r).not.toContain('guardar contacto');
  });
});

describe('guardar contactos a mano', () => {
  beforeEach(async () => {
    await resetDemo();
    resetOrchestrator();
    getNotifier().reset();
    resetContactOffers();
  });

  it('"guarda a @x como Nombre" y luego "mándale" ya lo encuentra por nombre', async () => {
    expect(await say('guarda a @gym-fit como Gimnasio')).toBe('Listo, guardé a Gimnasio (@gym-fit) en tus contactos de Belo.');
    expect(await say('mándale 50 mil a Gimnasio')).toContain('Te propongo enviar $50.000 a @gym-fit');
  });

  it('no duplica un contacto que ya existe', async () => {
    expect(await say('guarda a @sofi')).toBe('@sofi ya estaba en tus contactos como Sofi.');
  });

  it('"guardar contacto" sin factura pendiente pide el belotag', async () => {
    expect(await say('guardar contacto')).toContain('guarda a @sofi como Sofi');
  });
});
