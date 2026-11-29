// Datos ficticios de Francisco para el mock. Nada aquí es real (el repo es público).
import type { Balance, Contact, FxRate, Tx } from './types';

export const FRANCISCO_ID = 'francisco';

export type MockBeloState = {
  balances: Balance[];
  transactions: Tx[];
  contacts: Contact[];
  // Tasa del dólar del mock. Opcional para poder cargar estados guardados antes de que existiera.
  fx?: FxRate;
};

// Tasa con la que arranca la demo: el dólar a 4.000 y el promedio del mes un poco más abajo
export const INITIAL_FX: FxRate = { copPerUsdt: '4000.00', avg30d: '3950.00', at: '2026-11-28T09:00:00-05:00' };

// Devuelve una copia nueva cada vez, para que reiniciar la demo deje siempre el mismo estado
export function franciscoInitialState(): MockBeloState {
  return {
    balances: [
      { currency: 'COLt', available: '1450000.00', yield: { rate: '0.14' }, earned: '3120.55' },
      { currency: 'USDT', available: '120.50', yield: { rate: '0.10' }, earned: '0.85' },
    ],
    transactions: [
      {
        id: 'tx-001',
        type: 'transfer',
        direction: 'in',
        // Un proyecto aparte en pesos; el sueldo llega en dólares (USD 1.800, el que dispara la demo)
        amount: { amount: '650000.00', currency: 'COLt' },
        counterparty: '@estudio-norte',
        description: 'Pago ilustraciones (proyecto aparte)',
        status: 'success',
        at: '2026-11-27T15:00:00-05:00',
      },
      {
        id: 'tx-002',
        type: 'transfer',
        direction: 'out',
        amount: { amount: '350000.00', currency: 'COLt' },
        // Su parte de la administración y los servicios, que le paga a Daniel cada fin de mes (D28)
        counterparty: '@daniel-apto',
        description: 'Administración y servicios del apto',
        status: 'success',
        at: '2026-11-28T08:30:00-05:00',
      },
    ],
    contacts: [
      { id: 'ct-mama', name: 'Mamá', belotag: '@mama-gomez' },
      { id: 'ct-sofi', name: 'Sofi', belotag: '@sofi' },
      { id: 'ct-estudio', name: 'Estudio Norte', belotag: '@estudio-norte' },
      // Compañero de apartamento: Francisco le paga su parte del arriendo
      { id: 'ct-daniel', name: 'Daniel', belotag: '@daniel-apto' },
      { id: 'ct-internet', name: 'Conexión Hogar', belotag: '@conexion-hogar' },
    ],
    fx: { ...INITIAL_FX },
  };
}
