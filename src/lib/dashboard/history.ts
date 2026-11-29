// Historial de ejemplo de Francisco en 2026, de enero hasta el día antes de que empiece la demo. La demo solo
// trae dos movimientos reales, y un resumen anual con uno o dos datos no muestra nada. Es ficticio y
// determinístico (siempre el mismo), y la página lo dice. Lo que pasa en la demo va encima.
import Decimal from 'decimal.js';
import type { DashTx } from './types';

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

// Francisco cobra en dólares: lo que le pagan cada mes y la tasa a la que lo cambió (ficticio)
const USD_POR_MES = [1650, 1800, 1700, 1950, 1800, 2100, 1750, 1800, 2000, 1850, 1800];
const TASA_POR_MES = [4380, 4290, 4150, 4100, 4050, 3980, 4020, 4110, 4060, 3990, 3950];

const pad = (n: number) => String(n).padStart(2, '0');
const at = (m: number, d: number, h = 12) => `2026-${pad(m)}-${pad(d)}T${pad(h)}:00:00-05:00`;
// Plata en pesos redondeada a cientos, como se ve en un extracto
const pesos = (n: number) => new Decimal(Math.round(n / 100) * 100).toFixed(2);

/** Movimientos ficticios de 2026 hasta `until` (sin incluirlo), en pesos. */
export function franciscoHistory2026(until: string): DashTx[] {
  const rnd = seeded(2026);
  const between = (lo: number, hi: number) => lo + rnd() * (hi - lo);
  const txs: DashTx[] = [];
  let seq = 0;
  const add = (kind: DashTx['kind'], date: string, description: string, amount: number) => {
    if (Date.parse(date) >= Date.parse(until)) return;
    txs.push({ id: `hist-${++seq}`, date, description, amount: pesos(amount), kind, example: true });
  };

  for (let m = 1; m <= 11; m++) {
    const i = m - 1;
    // Ingresos
    add('ingreso', at(m, 2, 10), `Pago proyecto en dólares (USD ${USD_POR_MES[i]})`, USD_POR_MES[i] * TASA_POR_MES[i]);
    if ([3, 7, 10].includes(m)) add('ingreso', at(m, 18, 16), 'Proyecto de logo para cliente', between(450_000, 750_000));
    add('ingreso', at(m, 28, 6), 'Rendimientos de pesos digitales', between(14_000, 26_000));
    if ([5, 9].includes(m)) add('ingreso', at(m, 21, 19), 'Devolución de una compra', between(40_000, 120_000));

    // Gastos fijos (los mismos pagos que el seed de Francisco: su parte del arriendo, internet)
    add('gasto', at(m, 1, 8), 'Arriendo (parte de Francisco)', 1_100_000);
    add('gasto', at(m, 18, 9), 'Luz y agua (Enel y Acueducto)', between(70_000, 125_000));
    add('gasto', at(m, 27, 9), 'Internet Conexión Hogar', 89_900);
    add('gasto', at(m, 12, 9), 'Plan de celular', 45_900);
    add('gasto', at(m, 15, 20), 'Netflix', 26_900);
    add('gasto', at(m, 16, 20), 'Spotify', 16_900);
    add('gasto', at(m, 4, 7), 'Gimnasio (mensualidad)', 99_000);

    // Gastos variables
    for (const d of [3, 10, 17, 24]) add('gasto', at(m, d, 18), 'Mercado en el supermercado', between(160_000, 285_000));
    const comidas = 3 + Math.floor(rnd() * 3);
    for (let k = 0; k < comidas; k++) add('gasto', at(m, 5 + k * 5, 13), 'Almuerzo en restaurante', between(25_000, 70_000));
    if (rnd() > 0.3) add('gasto', at(m, 22, 20), 'Domicilio Rappi', between(32_000, 75_000));
    for (const d of [1, 9, 16, 23]) add('gasto', at(m, d, 7), 'Recarga TuLlave TransMilenio', 25_000);
    const taxis = 1 + Math.floor(rnd() * 2);
    for (let k = 0; k < taxis; k++) add('gasto', at(m, 13 + k * 7, 22), 'Taxi de regreso', between(15_000, 35_000));
    if (rnd() > 0.5) add('gasto', at(m, 11, 17), 'Droguería', between(18_000, 85_000));
    const compras = Math.floor(rnd() * 3);
    for (let k = 0; k < compras; k++) add('gasto', at(m, 13 + k * 7, 15), 'Compra en tienda de ropa', between(60_000, 260_000));
    if (rnd() > 0.45) add('gasto', at(m, 26, 21), 'Cine con amigas', between(28_000, 60_000));
    if (m === 6) add('gasto', at(m, 14, 11), 'Reparación de la nevera', 380_000);
    if (m === 7) add('gasto', at(m, 3, 6), 'Vuelo Avianca a Cartagena', 460_000);
    if (m === 9) add('gasto', at(m, 2, 11), 'Imprevisto: cerrajero', 95_000);
    if (m === 10) add('gasto', at(m, 14, 16), 'Regalo de cumpleaños', 150_000);
  }
  return txs.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}
