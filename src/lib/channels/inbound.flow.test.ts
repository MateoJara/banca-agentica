// Flujo central de la demo con los módulos reales del equipo (vigía, motor, orquestador, pipeline,
// BeloMock y agente). Sin Twilio (las pruebas no cargan .env.local): ningún WhatsApp sale de aquí.
import { beforeEach, describe, expect, it } from 'vitest';
import type { InboundMessage } from '@/contratos';
import { getNotifier } from '@/lib/agent';
import { getBeloMock, FRANCISCO_ID } from '@/lib/belo';
import { getOrchestrator, resetOrchestrator } from '@/lib/orchestrator';
import { runPipeline } from '@/lib/orchestrator/pipeline';
import { advanceClock, resetDemo, setDollarRate, simulateTransaction } from '@/lib/watcher';
import { processInbound } from './inbound';

const say = (text: string, channel: InboundMessage['channel'] = 'web') =>
  processInbound({ channel, from: FRANCISCO_ID, text, at: new Date().toISOString() }).then((r) => r.reply);

// Avisos de propuesta en la conversación (también guarda lo que escribe Francisco y las respuestas)
const propuestas = () => getNotifier().list(FRANCISCO_ID).filter((m) => m.text.includes('Te propongo'));

// D15: le llega su pago en dólares (lo simula el presentador en el panel)
const llegaElPago = () => simulateTransaction({ kind: 'income', amount: '1800', currency: 'USDT', description: 'Pago Northwind' });

describe('flujo central: pago en dólares → reparto → "sí, adelante" → aprobación → resultado', () => {
  beforeEach(async () => {
    await resetDemo();
    resetOrchestrator();
    getNotifier().reset();
  });

  it('corre de punta a punta por el chat', async () => {
    // El presentador simula el pago en el panel: el vigía lo detecta y el pipeline anuncia el reparto
    await say('saldo'); // el vigía conoce el estado inicial
    await runPipeline(FRANCISCO_ID, await llegaElPago());

    const avisos = propuestas();
    expect(avisos).toHaveLength(1);
    expect(avisos[0].from).toBe('agente');
    expect(avisos[0].text).toContain('Te llegó tu pago de USD 1.800');
    expect(avisos[0].text).toContain('*sí, adelante*');

    // "por qué" explica la propuesta recién creada
    expect(await say('por qué')).toContain('Regla: reparto de tu pago');

    // "1" → link de aprobación tipo Belo, sin pedir el código en el chat
    const r1 = await say('Sí, adelante');
    expect(r1).toContain('apruébalo en Belo');
    expect(r1).toContain('nunca aquí');

    // Francisco aprueba en la pantalla tipo Belo con el código del "correo"
    const proposal = getOrchestrator().latestProposal(FRANCISCO_ID)!;
    expect(proposal.status).toBe('awaiting_approval');
    const ref = r1.match(/aprobar\/([^\s/?]+)/)?.[1] ?? r1.match(/ref=([^\s&]+)/)?.[1];
    expect(ref, `no encontré la referencia en: ${r1}`).toBeTruthy();
    const code = getBeloMock().getApprovalCode(ref!);
    const approved = await getOrchestrator().approveOperation(ref!, code!);
    expect(approved.ok).toBe(true);
    expect(getOrchestrator().latestProposal(FRANCISCO_ID)!.status).toBe('success');

    // Ya no queda nada pendiente
    expect(await say('1')).toContain('No tienes ninguna propuesta pendiente');
  });

  it('el mensaje entrante también corre el vigía (D9) sin duplicar la propuesta', async () => {
    await say('saldo');
    await runPipeline(FRANCISCO_ID, await llegaElPago());
    await say('hola', 'whatsapp');
    await say('saldo', 'whatsapp');
    expect(propuestas()).toHaveLength(1);
  });

  it('H-36: "mándale 50 mil a mamá" → propuesta → "1" → aprobación, sin aviso doble', async () => {
    const r = await say('mándale 50 mil a mamá', 'whatsapp');
    expect(r).toContain('enviar $50.000 a @mama-francisco (regla: pedido tuyo)');
    expect(r).toContain('*sí, adelante*');
    // La propuesta va solo en la respuesta: una vez en la conversación, no dos
    expect(propuestas()).toHaveLength(1);

    const r1 = await say('dale', 'whatsapp');
    const ref = r1.match(/aprobar\/([^\s/?]+)/)?.[1];
    expect(ref, `no encontré la referencia en: ${r1}`).toBeTruthy();
    const approved = await getOrchestrator().approveOperation(ref!, getBeloMock().getApprovalCode(ref!)!);
    expect(approved.ok).toBe(true);
  });

  it('H-36: dividir la cuenta con alguien que no está en los contactos lo dice', async () => {
    expect(await say('divide 180 mil entre 4, pagó papá')).toContain('No encontré a «papá»');
  });

  it('la conversación queda guardada en orden para el chat web (#16)', async () => {
    await say('saldo');
    await runPipeline(FRANCISCO_ID, await llegaElPago());
    await say('por qué', 'whatsapp');
    const conv = getNotifier()
      .list(FRANCISCO_ID)
      .map((m) => `${m.from}: ${m.text.split('\n')[0]}`);
    expect(conv).toEqual([
      'francisco: saldo',
      'agente: Tu saldo disponible:',
      'agente: ¡Te llegó tu pago de USD 1.800! Te propongo repartirlo así:',
      'francisco: por qué',
      expect.stringMatching(/^agente: Por qué te propuse/),
    ]);
  });
});

describe('D15: nunca dos propuestas esperando a la vez', () => {
  beforeEach(async () => {
    await resetDemo();
    resetOrchestrator();
    getNotifier().reset();
  });

  const esperando = () => getOrchestrator().listLog(FRANCISCO_ID).filter((x) => x.proposal.status === 'proposed');

  it('con el reparto sin responder, el dólar alto no manda la alerta', async () => {
    await say('saldo');
    await runPipeline(FRANCISCO_ID, await llegaElPago());
    await runPipeline(FRANCISCO_ID, await setDollarRate('4300'));
    expect(esperando().map((x) => x.proposal.ruleType)).toEqual(['income_split']);
  });

  it('si llega el pago con un recordatorio pendiente, el recordatorio se vence y queda solo el reparto', async () => {
    await say('saldo');
    await runPipeline(FRANCISCO_ID, await advanceClock(24)); // dom 29: recordatorio del internet
    expect(esperando().map((x) => x.proposal.ruleType)).toEqual(['bill_reminder']);
    await runPipeline(FRANCISCO_ID, await llegaElPago());
    expect(esperando().map((x) => x.proposal.ruleType)).toEqual(['income_split']);
    expect(getNotifier().list(FRANCISCO_ID).map((m) => m.text).join('\n')).toContain(
      'Dejé de lado la propuesta de $89.900 para que veas primero tu pago. No se movió nada.',
    );
  });
});
