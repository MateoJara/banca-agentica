// Historial de ejemplo de Francisco en 2026 (D28), de enero hasta el día antes de que empiece la demo. Sigue su
// historia: diseñador freelance de 24 años en Bogotá que trabaja remoto para Northwind y cobra en dólares
// (USDT) a su Belo cada fin de mes, más proyectos sueltos en pesos de Estudio Norte. Comparte apartamento en
// Chapinero con Daniel (@daniel-apto): le paga su parte del arriendo el 1 y la administración con servicios
// cerca del 28; el internet de Conexión Hogar vence el 30. Antes del agente cambiaba casi todo el pago a pesos
// de una vez y mandaba lo que sobraba a su cuenta de Bancolombia. En agosto la declaración de renta lo cogió
// sin plata apartada (por eso ahora el agente aparta 15% para impuestos) y en julio se fue a Cartagena.
// Es ficticio y determinístico (siempre el mismo), y la página lo dice. Lo que pasa en la demo va encima:
// el pago de Estudio Norte del 27 nov y la administración del 28 nov son los movimientos del Belo simulado.
import Decimal from 'decimal.js';
import type { DashTx } from './types';


// El ejemplo llega hasta aquí como mucho (la demo arranca el 28 nov)
const EXAMPLE_END = '2026-11-28T00:00:00-05:00';

export type ExampleOperation = 'transfer' | 'swap' | 'retiro';

/** Un movimiento del ejemplo en su moneda y en pesos. */
export type ExampleMovement = {
  id: string;
  date: string; // ISO 8601 con hora de Colombia
  description: string;
  kind: 'ingreso' | 'gasto';
  amount: string; // en su moneda
  currency: 'COLt' | 'USDT';
  amountCop: string; // en pesos
  counterparty: string | null;
  // transfer: plata que entra o sale; swap: cambio de dólares a pesos; retiro: envío a su otra cuenta.
  // Los cambios y los envíos a su otra cuenta no son ingresos ni gastos del resumen.
  operation: ExampleOperation;
};

// Generador de números al azar con semilla: mismo historial en cada corrida y en cada computador
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Lo que Northwind le pagó cada mes (horas facturadas) y el dólar promedio de ese mes (ficticios)
const NORTHWIND_USD = [1650, 1800, 1700, 1800, 1950, 1800, 1800, 1750, 2000, 1800];
const TASA_POR_MES = [4380, 4290, 4150, 4100, 4050, 3980, 4020, 4110, 4060, 3990, 3950];
// Proyectos en pesos de Estudio Norte: [mes, día, descripción, pesos]
const ESTUDIO_NORTE: [number, number, string, number][] = [
  [2, 19, 'Pago proyecto de empaque', 1_200_000],
  [5, 15, 'Pago ilustraciones para redes', 950_000],
  [8, 21, 'Pago manual de marca', 1_500_000],
  [10, 9, 'Pago piezas para campaña', 800_000],
];
// Gastos que pasaron una sola vez: [mes, día, hora, descripción, pesos]
const PUNTUALES: [number, number, number, string, number][] = [
  [1, 10, 11, 'Lentes nuevos en la óptica', 240_000],
  [2, 8, 21, 'Curso de motion design en Domestika', 189_000],
  [3, 14, 19, 'Concierto Estéreo Picnic', 450_000],
  [4, 18, 10, 'Odontólogo (limpieza)', 120_000],
  [5, 10, 12, 'Regalo Día de la Madre', 160_000],
  [6, 9, 15, 'Reparación del computador', 380_000],
  [7, 3, 6, 'Vuelo a Cartagena (Avianca)', 540_000],
  [7, 4, 15, 'Hotel en Cartagena', 690_000],
  [7, 5, 20, 'Cena en Cartagena', 145_000],
  [7, 6, 13, 'Almuerzo en Cartagena', 78_000],
  [8, 11, 9, 'Declaración de renta (DIAN)', 2_150_000],
  [9, 6, 16, 'Libro de tipografía en Panamericana', 98_000],
  [9, 20, 17, 'Chaqueta en Falabella', 220_000],
  [10, 17, 19, 'Regalo de cumpleaños para Sofi', 120_000],
  [10, 30, 18, 'Disfraz de Halloween en Mercado Libre', 85_000],
  [11, 7, 11, 'Droguería Cruz Verde', 46_000],
];
const MERCADOS: [string, number, number][] = [
  ['Mercado en Carulla', 140_000, 200_000],
  ['Mercado en el D1', 65_000, 105_000],
  ['Mercado en el Éxito', 110_000, 160_000],
  ['Mercado en el D1', 65_000, 105_000],
];
// Lo que deja en pesos después de mandar lo que sobra a Bancolombia, además de lo que va a gastar hasta el
// próximo pago
const COLCHON_PESOS = 300_000;
/** Los pesos que Francisco traía de diciembre (no se muestran; sirven para que el saldo nunca quede negativo). */
export const EXAMPLE_START_PESOS = 3_200_000;
const ADOBE_USD = '29.99';

const pad = (n: number) => String(n).padStart(2, '0');
const at = (m: number, d: number, h = 12, min = 0) => `2026-${pad(m)}-${pad(d)}T${pad(h)}:${pad(min)}:00-05:00`;
const lastDay = (m: number) => new Date(Date.UTC(2026, m, 0)).getUTCDate();
// Plata en pesos redondeada a cientos, como se ve en un extracto
const roundPesos = (n: number | Decimal) => new Decimal(n).div(100).round().times(100);
const usd = (n: number) => new Intl.NumberFormat('es-CO').format(n);

type Draft = Omit<ExampleMovement, 'id' | 'amount' | 'amountCop'> & { amount: Decimal; amountCop: Decimal };

/** El año de ejemplo completo (hasta antes del 28 nov), con cambios de moneda y envíos a su otra cuenta. */
function buildYear(): Omit<ExampleMovement, 'id'>[] {
  const rnd = seeded(2026);
  const between = (lo: number, hi: number) => lo + rnd() * (hi - lo);
  const drafts: Draft[] = [];
  const pesos = (kind: Draft['kind'], date: string, description: string, amount: number, counterparty: string | null = null) => {
    const v = roundPesos(amount);
    drafts.push({ date, description, kind, amount: v, currency: 'COLt', amountCop: v, counterparty, operation: 'transfer' });
  };

  for (let m = 1; m <= 11; m++) {
    const rate = TASA_POR_MES[m - 1];
    // El dólar del día se mueve un poco alrededor del promedio del mes
    const dayRate = () => Math.round(rate * (1 + (rnd() - 0.5) * 0.02));

    // Gastos fijos: los mismos de los pagos fijos de Francisco (arriendo e internet) y sus suscripciones
    pesos('gasto', at(m, 1, 8), 'Arriendo (parte de Francisco)', 1_100_000, '@daniel-apto');
    pesos('gasto', at(m, 4, 7), 'Gimnasio Bodytech', 109_900);
    const adobeRate = dayRate();
    drafts.push({
      date: at(m, 5, 9),
      description: 'Adobe Creative Cloud',
      kind: 'gasto',
      amount: new Decimal(ADOBE_USD),
      currency: 'USDT',
      amountCop: roundPesos(new Decimal(ADOBE_USD).times(adobeRate)),
      counterparty: null,
      operation: 'transfer',
    });
    pesos('gasto', at(m, 12, 9), 'Plan de celular Claro', 55_900);
    pesos('gasto', at(m, 15, 20), 'Netflix', 26_900);
    pesos('gasto', at(m, 16, 20), 'Spotify', 16_900);
    pesos('gasto', at(m, 28, 9), 'Administración y servicios del apto', between(320_000, 380_000), '@daniel-apto');
    pesos('gasto', at(m, lastDay(m), 9), 'Internet Conexión Hogar', 89_900, '@conexion-hogar');

    // Gastos del día a día
    [3, 10, 17, 24].forEach((d, k) => {
      const [name, lo, hi] = MERCADOS[k];
      pesos('gasto', at(m, d, 18), name, between(lo, hi));
    });
    const almuerzos = 2 + Math.floor(rnd() * 3);
    for (let k = 0; k < almuerzos; k++) pesos('gasto', at(m, 6 + k * 6, 13), 'Almuerzo en Chapinero', between(28_000, 45_000));
    const cafes = 2 + Math.floor(rnd() * 3);
    for (let k = 0; k < cafes; k++) pesos('gasto', at(m, 8 + k * 5, 16), 'Café en Juan Valdez', between(11_000, 18_000));
    if (rnd() > 0.25) pesos('gasto', at(m, 21, 20), 'Domicilio Rappi', between(35_000, 70_000));
    if (m % 2 === 1) pesos('gasto', at(m, 13, 20), 'Cena con Sofi', between(80_000, 120_000));
    pesos('gasto', at(m, 2, 7), 'Recarga TuLlave', 30_000);
    pesos('gasto', at(m, 14, 7), 'Recarga TuLlave', 30_000);
    const ubers = 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < ubers; k++) pesos('gasto', at(m, 9 + k * 8, 23), 'Uber de regreso', between(14_000, 32_000));
    if (rnd() > 0.5) pesos('gasto', at(m, 19, 21), 'Cine Colombia', between(22_000, 45_000));
    if (rnd() > 0.6) pesos('gasto', at(m, 23, 15), 'Ropa en Zara', between(80_000, 180_000));
    if (rnd() > 0.6) pesos('gasto', at(m, 11, 17), 'Droguería Cruz Verde', between(18_000, 60_000));

    // Ingresos: rendimientos de los pesos en Belo, Sofi que le devuelve su parte y los proyectos en pesos
    pesos('ingreso', at(m, 26, 6), 'Rendimientos de pesos digitales', between(15_000, 30_000));
    if (m % 2 === 1) pesos('ingreso', at(m, 14, 10), 'Sofi te devolvió su parte de la cena', between(40_000, 60_000), '@sofi');
    for (const [pm, pd, desc, value] of ESTUDIO_NORTE) if (pm === m) pesos('ingreso', at(m, pd, 16), desc, value, '@estudio-norte');

    // El pago de Northwind en dólares (el de noviembre llega en la demo) y el cambio a pesos de casi todo
    if (m <= NORTHWIND_USD.length) {
      const paid = NORTHWIND_USD[m - 1];
      const payRate = dayRate();
      drafts.push({
        date: at(m, 27, 10),
        description: 'Pago Northwind',
        kind: 'ingreso',
        amount: new Decimal(paid),
        currency: 'USDT',
        amountCop: roundPesos(new Decimal(paid).times(payRate)),
        counterparty: '@northwind',
        operation: 'transfer',
      });
      const changed = paid - 50;
      const swapRate = dayRate();
      const cop = roundPesos(new Decimal(changed).times(swapRate));
      drafts.push({
        date: at(m, 27, 15),
        description: `Cambio de USD ${usd(changed)} a pesos (dólar a $${usd(swapRate)})`,
        kind: 'gasto',
        amount: new Decimal(changed),
        currency: 'USDT',
        amountCop: cop,
        counterparty: null,
        operation: 'swap',
      });
      // Lo que sobra lo manda a Bancolombia el mismo día; la cifra se calcula abajo, con el saldo
      drafts.push({
        date: at(m, 27, 17),
        description: 'Envío a mi cuenta de ahorros en Bancolombia',
        kind: 'gasto',
        amount: new Decimal(0),
        currency: 'COLt',
        amountCop: new Decimal(0),
        counterparty: null,
        operation: 'retiro',
      });
    }
  }
  for (const [m, d, h, desc, value] of PUNTUALES) pesos('gasto', at(m, d, h), desc, value);

  const inYear = drafts
    .filter((t) => Date.parse(t.date) < Date.parse(EXAMPLE_END))
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date) || a.description.localeCompare(b.description));

  // Envíos a Bancolombia: deja en pesos lo que va a gastar hasta el próximo pago más un colchón, y manda el
  // resto (en cientos de miles). Así el saldo en pesos nunca queda negativo.
  const pesosDelta = (t: Draft) => {
    if (t.operation === 'swap') return t.amountCop; // entran pesos
    if (t.currency !== 'COLt') return new Decimal(0);
    return t.kind === 'ingreso' ? t.amount : t.amount.neg();
  };
  let balance = new Decimal(EXAMPLE_START_PESOS);
  inYear.forEach((t, i) => {
    if (t.operation === 'retiro') {
      const nextSwap = inYear.findIndex((u, j) => j > i && u.operation === 'swap');
      const window = inYear.slice(i + 1, nextSwap === -1 ? undefined : nextSwap);
      // Lo más bajo que llegaría el saldo antes del próximo pago (un ingreso tarde no paga un gasto temprano)
      let running = new Decimal(0);
      let lowest = new Decimal(0);
      for (const u of window) {
        running = running.plus(pesosDelta(u));
        lowest = Decimal.min(lowest, running);
      }
      const need = lowest.neg().plus(COLCHON_PESOS);
      const send = Decimal.max(0, balance.minus(need).div(100_000).floor().times(100_000));
      t.amount = send;
      t.amountCop = send;
    }
    balance = balance.plus(pesosDelta(t));
  });

  return inYear
    .filter((t) => t.operation !== 'retiro' || t.amount.gt(0))
    .map((t) => ({ ...t, amount: t.amount.toFixed(2), amountCop: t.amountCop.toFixed(2) }));
}

// Huella del contenido (FNV-1a de 32 bits): si el ejemplo cambia en lo que sea, cambia el prefijo de los ids
function fingerprint(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36).slice(0, 6);
}

const YEAR = buildYear();

/**
 * Los ids del ejemplo empiezan así ("ej-k3x9a2-001"). El prefijo lleva la huella del ejemplo: si el ejemplo
 * cambia, las demos que tenían el viejo lo borran y siembran el nuevo (lib/dashboard/sync).
 */
export const EXAMPLE_ID_PREFIX = `ej-${fingerprint(JSON.stringify(YEAR))}-`;

const WITH_IDS: ExampleMovement[] = YEAR.map((t, i) => ({ ...t, id: `${EXAMPLE_ID_PREFIX}${String(i + 1).padStart(3, '0')}` }));

/** Movimientos de ejemplo de 2026 hasta `until` (sin incluirlo), en su moneda y en pesos. */
export function franciscoExampleYear(until: string): ExampleMovement[] {
  return WITH_IDS.filter((t) => Date.parse(t.date) < Date.parse(until)).map((t) => ({ ...t }));
}

/** Lo que cuenta en el resumen: ingresos y gastos en pesos (sin cambios de moneda ni envíos a su otra cuenta). */
export function franciscoHistory2026(until: string): DashTx[] {
  return franciscoExampleYear(until)
    .filter((t) => t.operation === 'transfer')
    .map((t) => ({ id: t.id, date: t.date, description: t.description, amount: t.amountCop, kind: t.kind, example: true }));
}
