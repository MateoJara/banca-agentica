'use client';
// "Tu próximo pago" en /reglas: mientras Francisco cambia impuestos, ahorro, pesos del mes o topes, muestra
// qué le propondría el agente con su próximo pago y avisa si un tope lo frenaría (lib/rules/preview).
import Decimal from 'decimal.js';
import { useEffect, useRef, useState } from 'react';
import type { EditableField } from '@/lib/rules/edit';
import { formatCop } from '@/lib/engine/money';
import { PREVIEW_FIELDS, previewSplit, type PreviewField } from '@/lib/rules/preview';

export type SplitPreviewProps = {
  saved: Partial<Record<EditableField, string>>;
  income: string;
  rate: string;
  now: string;
};

const usd = (v: string) => `USD ${formatCop(new Decimal(v))}`;
const cop = (v: string) => `$${formatCop(new Decimal(v).floor())}`;

export function SplitPreview({ saved, income, rate, now }: SplitPreviewProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState<Partial<Record<PreviewField, string>>>({});

  useEffect(() => {
    const el = ref.current?.closest('form');
    if (!el) return;
    const read = () => {
      const next: Partial<Record<PreviewField, string>> = {};
      for (const f of PREVIEW_FIELDS) {
        const input = el.elements.namedItem(f);
        if (input instanceof HTMLInputElement) next[f] = input.value;
      }
      setForm(next);
    };
    read();
    el.addEventListener('input', read);
    return () => el.removeEventListener('input', read);
  }, []);

  const p = previewSplit({ form, saved, income, rate, now });

  return (
    <div
      ref={ref}
      className={`rounded-2xl border p-4 text-sm ${p.kind === 'blocked' ? 'border-belo-error/50 bg-belo-error/10' : ''}`}
      aria-live="polite"
    >
      <p className="font-semibold">
        Tu próximo pago{' '}
        <span className="font-normal text-belo-muted">
          ({usd(income)} con el dólar a {cop(rate)})
        </span>
      </p>
      {p.kind === 'invalid' && <p className="mt-1 text-belo-error">{p.errors[0]}</p>}
      {p.kind === 'none' && (
        <p className="mt-1 text-belo-muted">Con estos números no queda nada para cambiar a pesos: todo se queda en dólares.</p>
      )}
      {(p.kind === 'ok' || p.kind === 'blocked') && (
        <>
          <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 tabular-nums">
            <dt className="text-belo-muted">Impuestos (en dólares)</dt>
            <dd className="text-right">{usd(p.tax)}</dd>
            <dt className="text-belo-muted">Ahorro (en dólares)</dt>
            <dd className="text-right">{usd(p.save)}</dd>
            <dt className="text-belo-muted">A pesos para el mes</dt>
            <dd className="text-right">
              {usd(p.toPesos)} → <span className="font-semibold">{p.approx ? 'unos ' : ''}{cop(p.pesosShown)}</span>
            </dd>
            <dt className="text-belo-muted">Libres en dólares</dt>
            <dd className="text-right">{usd(p.free)}</dd>
          </dl>
          {p.kind === 'blocked' && p.cap && (
            <p role="alert" className="mt-2 font-semibold text-belo-error">
              Con tu tope {p.cap.binding === 'daily' ? 'al día' : 'al mes'} de {cop(p.cap.limit)}, el agente no te va a proponer
              este reparto: cambiar {cop(p.pesos)} lo pasa. Sube el tope o baja los pesos del mes.
            </p>
          )}
        </>
      )}
      <p className="mt-2 text-xs text-belo-muted">
        Es lo mismo que te propondría el agente, en un día sin otros movimientos. Nada se mueve sin tu aprobación.
      </p>
    </div>
  );
}
