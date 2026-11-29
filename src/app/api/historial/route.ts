// Exportar la bitácora a CSV (botón de /historial). Solo lectura; usa el mismo estado compartido que el panel.
import { FRANCISCO_ID } from '@/lib/belo';
import { withDemoState } from '@/lib/db/demo-state';
import { getOrchestrator } from '@/lib/orchestrator';
import { getBitacora, toCsv } from '@/app/panel/bitacora';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const csv = await withDemoState(async () => {
      getOrchestrator();
      return toCsv(getBitacora(FRANCISCO_ID));
    });
    return new Response(`﻿${csv}`, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="bitacora-banca-agentica.csv"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('[api/historial]', err);
    return new Response('No se pudo exportar la bitácora', { status: 503 });
  }
}
