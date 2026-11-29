// Descarga del resumen en Excel (botón de /resumen). Solo lectura.
import { dashboardDownload } from '@/lib/dashboard/download';

export const dynamic = 'force-dynamic';

export function GET() {
  return dashboardDownload('excel');
}
