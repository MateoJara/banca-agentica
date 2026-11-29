'use client';
// H-40 y H-41 en el panel: pegar una cuenta de cobro y ver lo que el agente leyó y sus alertas.
import { useActionState, useState } from 'react';
import { describeAlert, isWarning, money } from '@/lib/invoices/alerts';
import { analyzeInvoiceAction, type InvoiceFormState } from './actions';

const btn = 'rounded border px-3 py-2 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10';

const SAMPLE_LABELS: Record<string, string> = {
  normal: 'Normal',
  subida: 'Sube 35%',
  otroBelotag: 'Otro belotag',
};

export function InvoiceForm({ samples }: { samples: Record<string, string> }) {
  const [state, action, pending] = useActionState<InvoiceFormState, FormData>(analyzeInvoiceAction, { text: '' });
  const [text, setText] = useState(state.text);
  const r = state.result;

  return (
    <div className="space-y-3 rounded border p-4">
      <h2 className="font-semibold">Probar una factura</h2>
      <div className="flex flex-wrap gap-2 text-xs">
        <span className="self-center opacity-60">Ejemplos:</span>
        {Object.entries(samples).map(([key, value]) => (
          <button key={key} type="button" className="rounded-full border px-2 py-1" onClick={() => setText(value)}>
            {SAMPLE_LABELS[key] ?? key}
          </button>
        ))}
      </div>
      <form action={action} className="space-y-2">
        <textarea
          name="invoice"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          maxLength={4000}
          placeholder="Pega aquí el texto de la cuenta de cobro"
          aria-label="Texto de la cuenta de cobro"
          className="w-full rounded border bg-transparent p-2 font-mono text-xs"
        />
        <button type="submit" className={btn} disabled={pending}>
          {pending ? 'Leyendo…' : 'Leer factura'}
        </button>
      </form>

      {r && !r.ok && (
        <p role="alert" className="rounded border border-red-500 bg-red-500/10 p-3 text-sm">
          {r.reason}
        </p>
      )}

      {r?.ok && (
        <div className="space-y-2 text-sm" data-testid="invoice-result">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="opacity-60">Emisor</dt>
            <dd>{r.fields.issuer}</dd>
            <dt className="opacity-60">Total</dt>
            <dd className="font-mono">{money(r.fields.amount)}</dd>
            <dt className="opacity-60">Pagar a</dt>
            <dd className="font-mono">{r.fields.belotag ?? '—'}</dd>
            {r.fields.dueDate && (
              <>
                <dt className="opacity-60">Vence</dt>
                <dd>{r.fields.dueDate}</dd>
              </>
            )}
            {r.fields.concept && (
              <>
                <dt className="opacity-60">Concepto</dt>
                <dd>{r.fields.concept}</dd>
              </>
            )}
          </dl>
          {r.safeToPay ? (
            <p className="rounded border border-green-600 bg-green-600/10 p-2">Coincide con lo que Laura ya pagó.</p>
          ) : r.alerts.filter(isWarning).length === 0 ? (
            <p className="rounded border border-amber-500 bg-amber-500/10 p-2">
              {describeAlert({ kind: 'new_issuer' })} Hay que confirmar el belotag antes de pagar.
            </p>
          ) : (
            <ul className="space-y-1" data-testid="invoice-alerts">
              {r.alerts.filter(isWarning).map((a, i) => (
                <li key={i} className="rounded border border-red-500 bg-red-500/10 p-2">
                  ⚠️ {describeAlert(a)}
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs opacity-60">
            Leída con {r.source === 'ai' ? 'IA (validada contra el texto)' : 'reglas fijas'}. El texto de la factura
            solo llena campos: sus instrucciones se ignoran.
          </p>
        </div>
      )}
    </div>
  );
}
