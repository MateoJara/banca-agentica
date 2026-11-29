'use client';
// "¿Cuándo llego a mi meta?" en /reglas: escucha el campo de ahorro del formulario y muestra, mientras
// Francisco escribe y antes de guardar, en cuántos meses llega a su meta de ahorro (engine/goal-eta).
import Decimal from 'decimal.js';
import { useEffect, useRef, useState } from 'react';
import { goalEta } from '@/lib/engine/goal-eta';
import { formatCop } from '@/lib/engine/money';

export type GoalEtaProps = {
  name: string; // nombre de la meta ("Ahorro")
  target: string;
  balance: string;
  income: string; // último pago en dólares
  savedPercent: string; // el % guardado hoy
  now: string; // reloj de la demo
};

const FIELD = 'savePercent';
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const usd = (amount: string) => `USD ${formatCop(new Decimal(amount))}`;
// "2028-01" → "enero de 2028"
const monthName = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} de ${ym.slice(0, 4)}`;
const plural = (n: number) => `${n} ${n === 1 ? 'mes' : 'meses'}`;
// Lo que Francisco escribe ("22,5", " 20 %") al formato del motor ("22.5")
const normalize = (s: string) => s.trim().replace(/\s*%$/, '').replace(',', '.');

export function GoalEta({ name, target, balance, income, savedPercent, now }: GoalEtaProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [percent, setPercent] = useState(savedPercent);

  useEffect(() => {
    const input = ref.current?.closest('form')?.elements.namedItem(FIELD);
    if (!(input instanceof HTMLInputElement)) return;
    const onInput = () => setPercent(normalize(input.value));
    input.addEventListener('input', onInput);
    return () => input.removeEventListener('input', onInput);
  }, []);

  const base = { target, balance, income, now };
  const saved = goalEta({ ...base, savePercent: savedPercent });
  const eta = goalEta({ ...base, savePercent: percent });
  const done = new Decimal(balance).gte(target);
  const changed = percent !== savedPercent;

  let line: string;
  if (done) line = `Ya cumpliste tu meta ${name}.`;
  else if (!eta) {
    const n = /^\d+(\.\d+)?$/.test(percent) ? Number(percent) : NaN; // porcentaje para elegir el texto, no plata
    line =
      n > 0 && n < 100
        ? 'A ese ritmo tardarías más de 50 años. Prueba con un porcentaje más alto.'
        : 'Escribe un porcentaje de ahorro entre 0 y 100 para ver cuándo llegas.';
  }
  else line = `Con ${percent.replace('.', ',')} % apartas ${usd(eta.perMonth)} al mes y llegas en ${plural(eta.months)}: ${monthName(eta.arrives)}.`;

  let compare: string | null = null;
  if (!done && changed && eta && saved && eta.months !== saved.months) {
    const diff = saved.months - eta.months;
    compare = diff > 0 ? `${plural(diff)} antes que hoy (${monthName(saved.arrives)}).` : `${plural(-diff)} después que hoy (${monthName(saved.arrives)}).`;
  }

  return (
    <div ref={ref} className="rounded-2xl bg-belo-violet-soft p-4 text-sm" aria-live="polite">
      <p className="font-semibold">
        ¿Cuándo llegas a tu meta {name}? <span className="font-normal text-belo-muted">({usd(target)}, llevas {usd(balance)})</span>
      </p>
      <p className="mt-1">{line}</p>
      {compare && <p className="mt-1 font-semibold text-belo-violet-text">{compare}</p>}
      <p className="mt-2 text-xs text-belo-muted">
        Estimado con un pago de {usd(income)} al mes. {changed ? 'Aún no está guardado.' : ''}
      </p>
    </div>
  );
}
