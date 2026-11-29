// H-72 Comparador de perfiles: el mismo día de Laura (guion v2) con tres configuraciones de sus reglas,
// lado a lado. Corre el motor real en memoria; no guarda nada ni toca la demo de nadie.
import Decimal from 'decimal.js';
import Link from 'next/link';
import { formatMoney } from '@/lib/agent';
import type { Rule } from '@/contratos';
import { INITIAL_FX } from '@/lib/belo/laura';
import { capLimitsFromRules } from '@/lib/engine/caps';
import { compareProfiles, SCENARIO, type Step } from '@/lib/profiles/compare';

const cop = (amount: string) => formatMoney({ amount, currency: 'COLt' });
const usd = (amount: string) => formatMoney({ amount, currency: 'USDT' });
const pct = (v: string | undefined) => (v ? `${new Decimal(v).toFixed().replace('.', ',')}%` : '—');
const param = (rules: Rule[], type: Rule['type'], key: string) => rules.find((r) => r.type === type)?.params[key];

const BADGE: Record<Step['status'], { text: string; cls: string }> = {
  propuesta: { text: 'Te lo propone', cls: 'bg-green-600/10 text-green-800 dark:text-green-300' },
  frenada: { text: 'Lo frena un tope', cls: 'bg-red-600/10 text-red-800 dark:text-red-300' },
  sin_propuesta: { text: 'No te escribe', cls: 'bg-black/5 dark:bg-white/10' },
};

function StepBox({ title, step, children }: { title: string; step: Step; children?: React.ReactNode }) {
  const badge = BADGE[step.status];
  return (
    <div className="space-y-1.5 rounded border p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium">{title}</p>
        <span className={`rounded px-2 py-0.5 text-xs font-medium ${badge.cls}`}>{badge.text}</span>
      </div>
      {step.status === 'propuesta' ? children : <p className="opacity-80">{step.reason}</p>}
    </div>
  );
}

export default function PerfilesPage() {
  const results = compareProfiles();

  return (
    <main className="mx-auto max-w-5xl space-y-5 p-5 font-sans">
      <header className="space-y-1">
        <p className="text-xs uppercase tracking-wide opacity-60">Laura · agente de ahorro</p>
        <h1 className="text-2xl font-semibold">Mismo día, tres maneras de poner las reglas</h1>
        <p className="max-w-3xl text-sm opacity-80">
          A Laura le llega un pago de {usd(SCENARIO.incomeUsdt)} con el dólar a {cop(INITIAL_FX.copPerUsdt)}. Más tarde el dólar
          sube a {cop(SCENARIO.highRate)}, contra un promedio de {cop(INITIAL_FX.avg30d)}. Mismo motor, mismas reglas; solo
          cambian sus números. Cada cifra sale del motor real, y nada se mueve sin que Laura apruebe en Belo.
        </p>
      </header>

      <div className="grid gap-4 md:grid-cols-3">
        {results.map(({ profile, rules, split, fx, end }) => {
          const caps = capLimitsFromRules(rules);
          return (
            <section key={profile.id} className="space-y-3 rounded-lg border p-4" aria-labelledby={`p-${profile.id}`}>
              <div>
                <h2 id={`p-${profile.id}`} className="text-lg font-semibold">
                  {profile.name}
                </h2>
                <p className="text-sm opacity-80">{profile.idea}</p>
              </div>

              <dl className="grid grid-cols-2 gap-x-2 gap-y-1 text-xs">
                <dt className="opacity-60">Impuestos / ahorro</dt>
                <dd>
                  {pct(param(rules, 'income_split', 'taxPercent'))} / {pct(param(rules, 'income_split', 'savePercent'))}
                </dd>
                <dt className="opacity-60">Pesos para el mes</dt>
                <dd>{cop(param(rules, 'income_split', 'monthlyPesos') ?? '0')}</dd>
                <dt className="opacity-60">Avisa si el dólar sube</dt>
                <dd>{pct(param(rules, 'fx_alert', 'minAboveAvgPercent'))} sobre el promedio</dd>
                <dt className="opacity-60">Cambia de lo libre</dt>
                <dd>{pct(param(rules, 'fx_alert', 'convertPercent'))}</dd>
                <dt className="opacity-60">Tope al día</dt>
                <dd>{cop(caps.daily)}</dd>
              </dl>

              <StepBox title="1. Llega el pago" step={split}>
                {split.status === 'propuesta' && (
                  <ul className="space-y-0.5">
                    <li>Impuestos: {usd(split.draft.inputs.tax)}</li>
                    <li>Ahorro: {usd(split.draft.inputs.save)}</li>
                    <li>
                      A pesos: {usd(split.draft.amount.amount)} = {cop(split.pesos)}
                    </li>
                    <li>Libres en dólares: {usd(split.draft.inputs.free)}</li>
                  </ul>
                )}
              </StepBox>

              <StepBox title="2. El dólar sube" step={fx}>
                {fx.status === 'propuesta' && (
                  <p>
                    Cambiar {usd(fx.draft.amount.amount)} de {usd(fx.draft.inputs.free)} libres: recibe {cop(fx.pesos)},{' '}
                    {cop(fx.draft.inputs.extraVsAvg)} más que al promedio.
                  </p>
                )}
              </StepBox>

              <div className="rounded bg-black/5 p-3 text-sm dark:bg-white/10">
                <p className="text-xs opacity-60">Al final del día, si aprueba todo</p>
                <p>
                  {cop(end.colt)} en pesos · {usd(end.usdt)} ({usd(end.reservedUsdt)} en sobres)
                </p>
              </div>
            </section>
          );
        })}
      </div>

      <p className="text-xs opacity-70">
        Ejemplo con los datos de la demo; las tasas cambian. Laura elige sus números en{' '}
        <Link href="/reglas" className="underline">
          Tus reglas
        </Link>
        .
      </p>
    </main>
  );
}
