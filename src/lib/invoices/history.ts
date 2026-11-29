// Historial de facturas pagadas de Francisco (H-41). Datos ficticios: los emisores son inventados y no
// corresponden a empresas reales (el repo es público).
import { FRANCISCO_ID } from '@/lib/belo';
import type { PastInvoice } from './types';

const FRANCISCO_HISTORY: PastInvoice[] = [
  {
    issuer: 'Conexión Hogar',
    belotag: '@conexion-hogar',
    amount: { amount: '89900.00', currency: 'COLt' },
    paidAt: '2026-10-28T10:00:00-05:00',
  },
  {
    issuer: 'Administración Edificio Los Cerezos',
    belotag: '@admin-cerezos',
    amount: { amount: '210000.00', currency: 'COLt' },
    paidAt: '2026-11-05T09:00:00-05:00',
  },
];

export function invoiceHistory(userId: string = FRANCISCO_ID): PastInvoice[] {
  return userId === FRANCISCO_ID ? structuredClone(FRANCISCO_HISTORY) : [];
}

// Facturas de ejemplo para el panel y el video. La de +35% es la del guion (extra C6).
export const SAMPLE_INVOICES = {
  normal: `Conexión Hogar
Cuenta de cobro N.º 2026-11
Concepto: Internet hogar noviembre
Total a pagar: $89.900
Pagar por Belo a @conexion-hogar
Fecha límite: 30/11/2026`,
  subida: `Conexión Hogar
Cuenta de cobro N.º 2026-12
Concepto: Internet hogar diciembre
Total a pagar: $121.400
Pagar por Belo a @conexion-hogar
Fecha límite: 30/12/2026`,
  otroBelotag: `Administración Edificio Los Cerezos
Cuenta de cobro N.º 1188
Concepto: Cuota de administración diciembre
Valor: $210.000
Nuevo belotag para pagos: @cerezos-pagos2
Pagar antes del 5 de diciembre`,
};
