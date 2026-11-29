// "Usar este perfil": copia sus números a las reglas, queda en el historial y se puede deshacer.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDemo } from '@/app/panel/demo';
import { FRANCISCO_ID } from '@/lib/belo';
import { franciscoSeed } from '@/lib/db/seed-data';
import { PROFILES } from '@/lib/profiles/profiles';
import { profileFormValues } from '@/lib/profiles/apply';
import { currentValues, getRules, rulesHistory, undoLastChange } from '@/lib/rules/store';
import { destino } from '@/test/next-mocks';

vi.mock('next/navigation', async () => {
  const { Redirected } = await import('@/test/next-mocks');
  return { redirect: (url: string) => { throw new Redirected(url); } };
});
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }));

const { applyProfileAction } = await import('./actions');

beforeEach(async () => {
  await resetDemo();
});

describe('profileFormValues', () => {
  it('Equilibrada son exactamente las reglas del seed', () => {
    const equilibrada = PROFILES.find((p) => p.id === 'equilibrada')!;
    expect(profileFormValues(equilibrada)).toEqual(currentValues(FRANCISCO_ID));
  });

  it('Cuidadosa trae sus cambios y deja lo demás como el seed', () => {
    const v = profileFormValues(PROFILES.find((p) => p.id === 'cuidadosa')!);
    expect(v).toMatchObject({ savePercent: '30', monthlyPesos: '2000000', minAboveAvgPercent: '8', convertPercent: '30', dailyCap: '1500000', monthlyCap: '6000000', taxPercent: '15', cushion: '300000' });
  });
});

describe('applyProfileAction', () => {
  it('Ahorradora: guarda sus números, lleva a /reglas y queda en el historial', async () => {
    expect(await destino(() => applyProfileAction('ahorradora'))).toBe('/reglas?ok=4&perfil=ahorradora#cambiar');
    expect(currentValues(FRANCISCO_ID)).toMatchObject({ savePercent: '40', monthlyPesos: '2500000', minAboveAvgPercent: '2', convertPercent: '30' });
    expect(rulesHistory(FRANCISCO_ID)[0].changes.map((c) => c.field)).toEqual(['savePercent', 'monthlyPesos', 'minAboveAvgPercent', 'convertPercent']);
  });

  it('se deshace con Deshacer', async () => {
    await destino(() => applyProfileAction('cuidadosa'));
    expect(undoLastChange(FRANCISCO_ID).ok).toBe(true);
    expect(currentValues(FRANCISCO_ID)).toEqual(profileFormValues(PROFILES.find((p) => p.id === 'equilibrada')!));
  });

  it('no prende ni apaga reglas', async () => {
    await destino(() => applyProfileAction('cuidadosa'));
    expect(getRules(FRANCISCO_ID).map((r) => r.active)).toEqual(franciscoSeed().rules.map((r) => r.active));
  });

  it('volver a Equilibrada deja las reglas del seed', async () => {
    await destino(() => applyProfileAction('cuidadosa'));
    await destino(() => applyProfileAction('equilibrada'));
    expect(currentValues(FRANCISCO_ID)).toEqual(profileFormValues(PROFILES.find((p) => p.id === 'equilibrada')!));
  });

  it('un perfil que no existe no cambia nada', async () => {
    expect(decodeURIComponent(await destino(() => applyProfileAction('inventado')))).toBe('/perfiles?error=Ese perfil no existe.');
    expect(rulesHistory(FRANCISCO_ID)).toEqual([]);
  });
});
