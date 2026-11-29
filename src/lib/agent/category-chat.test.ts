// Categorías por el chat (D24): lo que entiende, lo que responde y lo que deja pasar al router.
import { beforeEach, describe, expect, it } from 'vitest';
import { FRANCISCO_ID } from '@/lib/belo';
import {
  addCategory,
  addKeywords,
  getCategories,
  removeCategory,
  resetCategories,
  updateCategory,
} from '@/lib/dashboard/category-store';
import { resetDemo } from '@/app/panel/demo';
import { categoryReply, parseCategoryIntent, type CategoryChatDeps } from './category-chat';
import { replyTo } from './index';

const deps: CategoryChatDeps = {
  list: getCategories,
  add: addCategory,
  update: updateCategory,
  addKeywords,
  remove: removeCategory,
  async spending() {
    return { monthLabel: 'noviembre', month: { comida: '1017300.00', casa: '1450000.00' }, year: { comida: '12266100.00' } };
  },
};
const say = (text: string) => categoryReply(FRANCISCO_ID, text, deps);

beforeEach(() => resetCategories());

describe('qué entiende', () => {
  it.each([
    ['mis categorías', { type: 'list' }],
    ['¿Qué categorías tengo?', { type: 'list' }],
    ['¿Cuánto gasté en comida este mes?', { type: 'spend', name: 'comida' }],
    ['cuanto llevo en Educación', { type: 'spend', name: 'Educación' }],
    ['Crea la categoría Mascotas con veterinaria, purina', { type: 'create', label: 'Mascotas', keywords: 'veterinaria, purina' }],
    ['nueva categoría suscripciones', { type: 'create', label: 'Suscripciones' }],
    ['renombra Comida a Mercado', { type: 'rename', from: 'Comida', to: 'Mercado' }],
    ['pon Netflix en Servicios', { type: 'keyword', keyword: 'Netflix', to: 'Servicios' }],
    ['los gastos de Rappi van en comida', { type: 'keyword', keyword: 'Rappi', to: 'comida' }],
    ['presupuesto de comida 1.200.000', { type: 'budget', name: 'comida', amount: '1200000.00' }],
    ['ponle presupuesto a Transporte de 200 mil', { type: 'budget', name: 'Transporte', amount: '200000.00' }],
    ['quita el presupuesto de comida', { type: 'budget', name: 'comida', amount: null }],
    ['borra la categoría Regalos', { type: 'delete', name: 'Regalos' }],
  ])('"%s"', (text, intent) => {
    expect(parseCategoryIntent(text)).toEqual(intent);
  });

  it.each(['saldo', 'pon 50 mil en viaje', 'manda 20 mil a @sofi', 'cambia 100 dólares a pesos', 'eso es de comida', 'hola', '¿cuánto gasté?'])(
    'no es de categorías: "%s"',
    (text) => {
      expect(parseCategoryIntent(text)).toBeNull();
    },
  );
});

describe('qué responde', () => {
  it('lista con lo gastado en el mes y cómo cambiarlas', async () => {
    const r = await say('mis categorías');
    expect(r).toContain('Tus 12 categorías');
    expect(r).toContain('• Comida: $1.017.300');
    expect(r).toContain('crea la categoría Mascotas');
  });

  it('gasto de una categoría, con presupuesto si lo tiene', async () => {
    expect(await say('¿cuánto gasté en comida?')).toBe('En Comida llevas $1.017.300 en noviembre. Te pasaste $317.300 de tu presupuesto de $700.000. En lo que va del año: $12.266.100.');
    updateCategory('comida', { budget: '' });
    expect(await say('¿cuánto gasté en comida?')).toBe('En Comida llevas $1.017.300 en noviembre. En lo que va del año: $12.266.100.');
    updateCategory('comida', { budget: '1000000' });
    expect(await say('cuánto gasté en comida')).toContain('Te pasaste $17.300 de tu presupuesto de $1.000.000');
  });

  it('una categoría que no existe la responde el router, no esta capa', async () => {
    expect(await say('¿cuánto gasté en la quincena?')).toBeNull();
    expect(await say('pon netflix en suscripciones')).toBeNull();
  });

  it('crear: si ya hay 12 lo dice; al borrar una, se puede', async () => {
    expect(await say('crea la categoría Mascotas')).toContain('máximo');
    expect(await say('borra la categoría Educación')).toBe('Borré la categoría *Educación*. Sus gastos pasan a *Otros* hasta que les busques otro lugar.');
    const r = await say('crea la categoría Mascotas con veterinaria, purina');
    expect(r).toContain('creé la categoría *Mascotas*');
    expect(r).toContain('*veterinaria*, *purina*');
    expect(getCategories().map((c) => c.label)).toContain('Mascotas');
  });

  it('renombrar, mover una palabra clave y presupuesto', async () => {
    expect(await say('renombra Comida a Mercado')).toBe('Listo: *Comida* ahora se llama *Mercado*. Tu resumen y tu Excel ya usan el nombre nuevo.');
    expect(await say('pon Netflix en Servicios')).toContain('*netflix* van en *Servicios*');
    expect(getCategories().find((c) => c.id === 'servicios')!.keywords).toContain('netflix');
    expect(await say('presupuesto de mercado 1.200.000')).toContain('el presupuesto de *Mercado* es $1.200.000 al mes; te quedan $182.700 este mes');
    expect(await say('quita el presupuesto de mercado')).toBe('Le quité el presupuesto a *Mercado*.');
    expect(await say('borra la categoría Otros')).toContain('no se puede borrar');
  });
});

describe('en el agente de verdad', () => {
  beforeEach(async () => {
    await resetDemo();
  });

  it('el chat responde de categorías con los datos del resumen', async () => {
    const r = await replyTo({ channel: 'web', from: FRANCISCO_ID, text: '¿cuánto gasté en casa?', at: '2026-11-28T10:00:00-05:00' });
    expect(r).toMatch(/^En Casa llevas \$[\d.]+ en noviembre\. (?:De tu presupuesto de \$1\.450\.000 te quedan \$[\d.]+\. )?En lo que va del año: \$[\d.]+\.$/);
  });

  it('"Reiniciar" devuelve las categorías de fábrica', async () => {
    await replyTo({ channel: 'web', from: FRANCISCO_ID, text: 'renombra Comida a Mercado', at: '2026-11-28T10:00:00-05:00' });
    expect(getCategories().find((c) => c.id === 'comida')!.label).toBe('Mercado');
    await resetDemo();
    expect(getCategories().find((c) => c.id === 'comida')!.label).toBe('Comida');
  });

  it('lo que no es de categorías sigue igual ("saldo")', async () => {
    const r = await replyTo({ channel: 'web', from: FRANCISCO_ID, text: 'saldo', at: '2026-11-28T10:00:00-05:00' });
    expect(r).toContain('Tu saldo disponible');
  });
});
