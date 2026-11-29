// Exportar el historial de pagos a CSV (botón de /historial, D26). Solo lectura; lee las tablas de movimientos.
import { withDemoState } from '@/lib/db/demo-state';
import { getPaymentHistory, paymentsCsv } from '@/lib/dashboard/payments';
import { getOrchestrator } from '@/lib/orchestrator';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const csv = await withDemoState(async () => {
      getOrchestrator();
      return paymentsCsv((await getPaymentHistory()).rows);
    });
    return new Response(`﻿${csv}`, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="historial-de-pagos.csv"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('[api/historial/pagos]', err);
    return new Response('No se pudo exportar el historial de pagos', { status: 503 });
  }
}
