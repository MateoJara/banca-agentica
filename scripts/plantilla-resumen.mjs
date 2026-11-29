// Regenera src/lib/dashboard/template/resumen-template.ts a partir de template/Resumen.xlsx.
// Uso: node scripts/plantilla-resumen.mjs (después de cambiar la plantilla)
import { readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('../src/lib/dashboard/template/', import.meta.url);
const b64 = readFileSync(new URL('Resumen.xlsx', dir)).toString('base64');
writeFileSync(
  new URL('resumen-template.ts', dir),
  [
    '// Plantilla Resumen.xlsx (la de Francisco, sin datos) en base64, para que el servidor la tenga en Vercel sin leer',
    '// archivos. La genera scripts/plantilla-resumen.mjs desde template/Resumen.xlsx; una prueba verifica que coinciden.',
    'export const RESUMEN_TEMPLATE_BASE64 =',
    `  '${b64}';`,
    '',
  ].join('\n'),
);
