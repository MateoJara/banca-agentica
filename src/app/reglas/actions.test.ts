// Guardar reglas desde /reglas: solo campos editables, errores visibles y nada a medias.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FRANCISCO_ID } from '@/lib/belo';
import { getRules } from '@/lib/rules/store';
import { resetDemo } from '@/app/panel/demo';
import { destino, form } from '@/test/next-mocks';

vi.mock('next/navigation', async () => {
  const { Redirected } = await import('@/test/next-mocks');
  return { redirect: (url: string) => { throw new Redirected(url); } };
});
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }));

const { saveRulesAction, undoRulesAction } = await import('./actions');
const param = (type: string, key: string) => getRules(FRANCISCO_ID).find((r) => r.type === type)?.params[key];

beforeEach(async () => {
  await resetDemo();
});

describe('saveRulesAction', () => {
  it('guarda el colchón escrito con puntos y dice cuántos campos cambiaron', async () => {
    expect(await destino(() => saveRulesAction(form({ cushion: '500.000' })))).toBe('/reglas?ok=1#cambiar');
    expect(param('idle_balance', 'cushion')).toBe('500000');
  });

  it('un campo que no es editable en el formulario se ignora', async () => {
    expect(await destino(() => saveRulesAction(form({ cushion: '400000', active: 'false', userId: 'otra' })))).toBe('/reglas?ok=1#cambiar');
    expect(getRules(FRANCISCO_ID).find((r) => r.type === 'idle_balance')?.active).toBe(true); // "active" del formulario no la apaga
  });

  it('el formulario sin cambios responde ok=0', async () => {
    expect(await destino(() => saveRulesAction(form({})))).toBe('/reglas?ok=0#cambiar');
  });

  it('si algo no valida, muestra el error y no guarda nada de lo demás', async () => {
    const url = await destino(() => saveRulesAction(form({ cushion: '700000', dailyCap: '20.000.000', monthlyCap: '1.000.000' })));
    const q = new URL(url, 'http://x').searchParams;
    expect(q.get('error')).toBe('El tope al día no puede ser mayor que el tope al mes.');
    // Lo escrito vuelve para que el formulario no lo pierda
    expect(q.get('escrito.cushion')).toBe('700000');
    expect(q.get('escrito.dailyCap')).toBe('20.000.000');
    expect(url.endsWith('#cambiar')).toBe(true);
    expect(param('idle_balance', 'cushion')).toBe('300000');
  });
});

describe('undoRulesAction', () => {
  it('deshace el último guardado y avisa', async () => {
    await destino(() => saveRulesAction(form({ cushion: '500.000' })));
    expect(await destino(() => undoRulesAction())).toBe('/reglas?deshecho=1#cambiar');
    expect(param('idle_balance', 'cushion')).toBe('300000');
  });

  it('sin cambios para deshacer muestra el error', async () => {
    expect(decodeURIComponent(await destino(() => undoRulesAction()))).toBe('/reglas?error=No hay cambios para deshacer.#cambiar');
  });
});
