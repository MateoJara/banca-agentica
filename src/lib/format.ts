// Formato de dinero para pantallas y mensajes. Sin dependencias de servidor: lo usan también los
// componentes del navegador (tarjetas del chat). Los montos siguen siendo string decimal, nunca number.
import type { Money } from '@/contratos';

/** Pone puntos de miles a la parte entera de un string decimal, sin pasar por float. */
function groupThousands(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** "1450000.00" COLt → "$1.450.000"; "12.5" USDT → "12,50 USDT". */
export function formatMoney(m: Money): string {
  const negative = m.amount.trim().startsWith('-');
  const [rawInt, rawDec = ''] = m.amount.trim().replace(/^[-+]/, '').split('.');
  const intPart = groupThousands(rawInt.replace(/^0+(?=\d)/, '') || '0');
  const sign = negative ? '-' : '';
  if (m.currency === 'COLt') return `${sign}$${intPart}`;
  const dec = (rawDec + '00').slice(0, 2);
  return `${sign}${intPart},${dec} USDT`;
}
