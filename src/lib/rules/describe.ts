// H-70 "Tus reglas": arma, en frases cortas y con los números reales, qué hace el agente con la plata
// de Francisco. Función pura: recibe las reglas, los pagos fijos y la tasa tal como están en main
// (franciscoRules, franciscoBills, getFxRate) y no guarda ni copia nada. Si una regla está apagada, su
// línea no aparece; si falta un dato, la línea se omite en vez de inventarlo.
import type { Currency, Rule } from '@/contratos';
import type { FxRate } from '@/lib/belo';
import { capLimitsFromRules } from '@/lib/engine/caps';
import { formatCop, isDecimalText, toDecimal } from '@/lib/engine/money';

// Pagos fijos del seed y los que Francisco crea desde el chat (D15). Sin monto o sin belotag, solo avisa.
export type RuleBill = { name: string; amount?: string; belotag?: string; currency: Currency; dueDay: number };

export type RulesView = {
  revisa: string[]; // lo que el agente mira
  propone: string[]; // lo que puede proponer, con sus números
  pregunta: string[]; // lo que siempre pasa por la aprobación de Francisco
  noHace: string[]; // límites duros
};

export type DescribeInput = {
  rules: readonly Rule[];
  bills: readonly RuleBill[];
  fx?: FxRate | null; // tasa de hoy; si Belo no responde, se omite esa parte
};

const pct = (v: string) => `${toDecimal(v).toFixed().replace('.', ',')}%`;
const cop = (v: string) => `$${formatCop(toDecimal(v))}`;
const usd = (v: string) => `USD ${formatCop(toDecimal(v))}`;
const money = (amount: string, currency: Currency) => (currency === 'USDT' ? usd(amount) : cop(amount));

// Solo valores con forma de número; un parámetro raro no rompe la pantalla, se salta
function num(params: Record<string, string>, key: string): string | null {
  const v = params[key];
  return v !== undefined && isDecimalText(v) ? v : null;
}

function active(rules: readonly Rule[], type: Rule['type']): Rule | undefined {
  return rules.find((r) => r.type === type && r.active);
}

export function describeRules({ rules, bills, fx }: DescribeInput): RulesView {
  const view: RulesView = { revisa: [], propone: [], pregunta: [], noHace: [] };

  // Lo que revisa
  view.revisa.push('Tus saldos en pesos (COLt) y en dólares (USDT) y tus movimientos en Belo.');
  if (fx && isDecimalText(fx.copPerUsdt) && isDecimalText(fx.avg30d)) {
    view.revisa.push(
      `La tasa del dólar: hoy ${cop(fx.copPerUsdt)} por USDT, contra un promedio de ${cop(fx.avg30d)} en 30 días.`,
    );
  }
  // El colchón sirve para "¿me alcanza?" aunque la regla de saldo ocioso esté apagada (D15)
  const cushionRule = rules.find((r) => r.type === 'idle_balance');
  const cushion = cushionRule && num(cushionRule.params, 'cushion');
  if (cushion) view.revisa.push(`Tu colchón: nunca te propone tocar los primeros ${cop(cushion)} de tus pesos.`);

  // Lo que te propone
  const split = active(rules, 'income_split');
  if (split) {
    const tax = num(split.params, 'taxPercent');
    const save = num(split.params, 'savePercent');
    const monthly = num(split.params, 'monthlyPesos');
    if (tax && save) {
      const rest = monthly
        ? `cambiar ${cop(monthly)} a pesos para el mes y dejar el resto libre en dólares`
        : 'cambiar el resto a pesos';
      view.propone.push(
        `Cuando te llega un pago en dólares: apartar ${pct(tax)} para impuestos y ${pct(save)} para tu ahorro (los dos en dólares), ${rest}.`,
      );
    }
  }
  const fxRule = active(rules, 'fx_alert');
  if (fxRule) {
    const above = num(fxRule.params, 'minAboveAvgPercent');
    const convert = num(fxRule.params, 'convertPercent');
    const minFree = num(fxRule.params, 'minFreeUsdt');
    if (above && convert) {
      const min = minFree && toDecimal(minFree).gt(0) ? `, si tienes al menos ${usd(minFree)} libres` : '';
      view.propone.push(
        `Cuando el dólar está ${pct(above)} o más sobre el promedio del mes: cambiar el ${pct(convert)} de tus dólares libres a pesos${min}. Te avisa una sola vez.`,
      );
    }
  }
  const billRule = active(rules, 'bill_reminder');
  if (billRule && bills.length > 0) {
    const days = num(billRule.params, 'daysBefore');
    const when = days === null ? 'antes de que venzan' : Number(days) === 1 ? 'un día antes' : `${days} días antes`;
    const payable = bills.filter((b) => b.belotag && b.amount && isDecimalText(b.amount));
    const onlyNotice = bills.filter((b) => !payable.includes(b));
    const list = (bs: readonly RuleBill[]) =>
      bs
        .map((b) => (b.amount && isDecimalText(b.amount) ? `${b.name} (${money(b.amount, b.currency)}, día ${b.dueDay})` : `${b.name} (día ${b.dueDay})`))
        .join(' y ');
    if (payable.length > 0) view.propone.push(`Recordarte y proponerte tus pagos fijos ${when}: ${list(payable)}.`);
    if (onlyNotice.length > 0) view.propone.push(`Avisarte ${when} de: ${list(onlyNotice)}. Esos los pagas tú.`);
  }
  const idleRule = active(rules, 'idle_balance');
  if (idleRule) {
    const hours = num(idleRule.params, 'idleHours');
    const percent = num(idleRule.params, 'percent');
    if (hours && percent) {
      view.propone.push(
        `Si tus pesos llevan ${hours} horas sin moverse: pasar a dólares el ${pct(percent)} de lo que tienes por encima del colchón, como ahorro.`,
      );
    }
  }
  const roundRule = active(rules, 'round_up');
  if (roundRule) {
    const multiple = num(roundRule.params, 'multiple');
    const at = roundRule.params.batchAt;
    if (multiple && at && /^\d{2}:\d{2}$/.test(at)) {
      view.propone.push(
        `Redondear tus gastos del día a ${cop(multiple)} y, a las ${at}, apartar la diferencia en un sobre de microahorro.`,
      );
    }
  }
  view.propone.push('Pagarle a alguien de tus contactos de Belo cuando tú se lo pides ("mándale 50 mil a mamá").');

  // Lo que siempre te pregunta
  view.pregunta.push(
    'Todo lo que mueve plata: te muestra la propuesta y la cuenta, y solo sigue si le dices que sí.',
    'La aprobación final es en Belo, con el link y el código que te llega al correo. Las propuestas vencen a los 15 minutos.',
    'Te explica cada propuesta: qué regla la activó, con qué datos y cuánto te queda. Escribe "por qué" cuando quieras.',
  );

  // Lo que el agente no hace
  const caps = capLimitsFromRules(rules);
  view.noHace.push(
    'Aprobar por ti: sin tu código de Belo no se mueve nada.',
    'Pedirte el código por el chat. Si alguien te lo pide, no es el agente.',
    `Pasar tus topes: ${cop(caps.daily)} al día y ${cop(caps.monthly)} al mes. Si una propuesta no cabe, la recorta o la frena y te lo dice.`,
    'Pagarle a alguien que no está en tus contactos de Belo ni en tus pagos fijos.',
    'Decidir montos con IA: la IA solo entiende lo que escribes; las cuentas las hace un motor con tus reglas.',
  );

  return view;
}
