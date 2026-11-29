// Descarga del resumen en PDF (botón de /resumen). Solo lectura.
import { dashboardDownload } from '@/lib/dashboard/download';

export const dynamic = 'force-dynamic';

export function GET() {
  return dashboardDownload('pdf');
}
