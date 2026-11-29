// Fechas de calendario en Bogotá (UTC-5, sin horario de verano). Los periodos de idempotencia y
// de topes se cuentan en hora de Francisco, no en UTC.
const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// "2026-11-28"
export function bogotaDay(iso: string): string {
  return formatter.format(new Date(iso));
}

// "2026-11"
export function bogotaMonth(iso: string): string {
  return bogotaDay(iso).slice(0, 7);
}
