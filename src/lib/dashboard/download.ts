// Arma la descarga del resumen (Excel o PDF) con el estado de la demo. Lo usan las dos rutas de /api/resumen.
import { FRANCISCO_ID } from '@/lib/belo';
import { withDemoState } from '@/lib/db/demo-state';
import { getOrchestrator } from '@/lib/orchestrator';
import { getDashboard } from './data';
import { fillResumen } from './template-fill';
import type { Dashboard } from './types';
import { workbookPdf } from './workbook-pdf';

// El Excel es la plantilla Resumen.xlsx de Francisco con sus datos; el PDF es ese mismo Excel convertido, hoja por hoja
const excel = (d: Dashboard) => fillResumen(d).book.toBuffer();
const pdf = (d: Dashboard) => {
  const { book, evaluator } = fillResumen(d);
  return workbookPdf(book, evaluator, `Resumen ${d.year} · Francisco`);
};

const FORMATS = {
  excel: {
    build: excel,
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ext: 'xlsx',
  },
  pdf: { build: pdf, type: 'application/pdf', ext: 'pdf' },
} as const;

export async function dashboardDownload(format: keyof typeof FORMATS): Promise<Response> {
  const f = FORMATS[format];
  try {
    const file = await withDemoState(async () => {
      getOrchestrator();
      return f.build(await getDashboard(FRANCISCO_ID));
    });
    return new Response(new Uint8Array(file), {
      headers: {
        'Content-Type': f.type,
        'Content-Disposition': `attachment; filename="resumen-2026-francisco.${f.ext}"`,
        'Content-Length': String(file.length),
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error(`[api/resumen/${format}]`, err);
    return new Response('No se pudo generar el resumen', { status: 503 });
  }
}
