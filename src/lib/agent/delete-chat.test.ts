// Borrar desde el chat: metas, recordatorios y contactos que creó Francisco.
import { describe, expect, it } from 'vitest';
import { BeloMock } from '@/lib/belo/mock';
import { deleteReply, parseDelete } from './delete-chat';

describe('parseDelete', () => {
  it.each([
    ['borra la meta Moto', { kind: 'goal', name: 'moto' }],
    ['Elimina mi meta de la bici', { kind: 'goal', name: 'la bici' }],
    ['borra el recordatorio de Netflix', { kind: 'bill', name: 'netflix' }],
    ['quita el recordatorio para pagar el gimnasio.', { kind: 'bill', name: 'gimnasio' }],
    ['borra a @Sofi-Nueva de mis contactos', { kind: 'contact', name: '@sofi-nueva' }],
    ['elimina el contacto Edificio', { kind: 'contact', name: 'edificio' }],
  ])('%s', (text, out) => expect(parseDelete(text)).toEqual(out));

  it('no confunde otras frases', () => {
    expect(parseDelete('quiero ahorrar para una moto')).toBeNull();
    expect(parseDelete('mándale 50 mil a mamá')).toBeNull();
    expect(parseDelete(undefined)).toBeNull();
  });
});

describe('borrar contactos en el Belo simulado', () => {
  it('borra un contacto guardado desde el chat y protege los de la demo', () => {
    const belo = new BeloMock(() => '2026-11-28T09:00:00-05:00');
    belo.addContact('francisco', { name: 'Edificio', belotag: '@admin-cerezos' });
    expect(belo.removeContact('francisco', '@admin-cerezos')).toMatchObject({ ok: true, contact: { name: 'Edificio' } });
    expect(belo.removeContact('francisco', '@sofi')).toEqual({ ok: false, reason: 'Sofi viene con la demo y no se puede borrar' });
    expect(belo.removeContact('francisco', '@nadie')).toEqual({ ok: false, reason: 'No tienes un contacto @nadie' });
  });
});

describe('deleteReply', () => {
  it('responde en una frase lo que pasó', () => {
    const deps = {
      removeGoal: () => ({ ok: true as const, goal: { name: 'Moto' } }),
      removeBill: () => ({ ok: false as const, reason: 'No tienes ese recordatorio' }),
      removeContact: () => ({ ok: true as const, contact: { name: 'Edificio', belotag: '@admin-cerezos' } }),
    };
    expect(deleteReply('francisco', { kind: 'goal', name: 'moto' }, deps)).toContain('borré la meta Moto');
    expect(deleteReply('francisco', { kind: 'bill', name: 'x' }, deps)).toBe('No tienes ese recordatorio.');
    expect(deleteReply('francisco', { kind: 'contact', name: 'x' }, deps)).toContain('borré a Edificio (@admin-cerezos)');
  });
});
