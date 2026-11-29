// Diagnóstico: GET /api/salud dice si la base de datos responde y qué está configurado (src/lib/health.ts).
// Sin llaves ni datos de Francisco. Responde 503 si la base de datos está configurada y no contesta.
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';
import { checkDb, healthReport } from '@/lib/health';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = getDb();
  const status = await checkDb(db ? () => db.from('demo_state').select('user_id', { head: true, count: 'exact' }).limit(1) : null);
  const report = healthReport(process.env, status);
  return NextResponse.json(report, { status: report.ok ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
}
