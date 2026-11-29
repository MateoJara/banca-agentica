'use client';
// Interruptor de una regla. Cambia al instante en pantalla y guarda por detrás; si falla, vuelve como estaba
// y dice por qué. No recarga la página.
import { useOptimistic, useState, useTransition } from 'react';
import type { RuleType } from '@/contratos';
import { setRuleActiveAction } from './actions';

export function RuleToggle({ type, title, active }: { type: RuleType; title: string; active: boolean }) {
  const [shown, setShown] = useOptimistic(active);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function toggle() {
    const next = !shown;
    setError(null);
    startTransition(async () => {
      setShown(next);
      const res = await setRuleActiveAction(type, next);
      if (!res.ok) setError(res.error);
    });
  }

  return (
    <span className="flex shrink-0 flex-col items-end gap-1">
      <button
        type="button"
        role="switch"
        aria-checked={shown}
        aria-label={`${title}: ${shown ? 'prendido' : 'apagado'}`}
        aria-busy={pending}
        onClick={toggle}
        className={`relative h-7 w-12 rounded-full transition-colors ${shown ? 'bg-belo-mint' : 'bg-white/15'}`}
      >
        <span className={`absolute top-1 size-5 rounded-full bg-white shadow transition-all ${shown ? 'left-6' : 'left-1'}`} />
      </button>
      {error && (
        <span role="alert" className="text-[11px] text-belo-error">
          {error}
        </span>
      )}
    </span>
  );
}
