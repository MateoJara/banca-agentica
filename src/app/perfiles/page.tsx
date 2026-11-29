// H-72 Comparador de perfiles: el mismo día de Francisco (guion v2) con tres configuraciones de sus reglas,
// lado a lado. Corre el motor real en memoria; no guarda nada ni toca la demo de nadie.
import Decimal from 'decimal.js';
import Link from 'next/link';
import { formatMoney } from '@/lib/agent';
import type { Rule } from '@/contratos';
import { INITIAL_FX } from '@/lib/belo/francisco';
import { franciscoSeed } from '@/lib/db/seed-data';
import { capLimitsFromRules } from '@/lib/engine/caps';
import { compareProfiles, SCENARIO, type Step } from '@/lib/profiles/compare';
import { SiteFooter, SiteNav } from '@/components/Shell';
import { applyProfileAction } from './actions';

const cop = (amount: string) => formatMoney({ amount, currency: 'COLt' });
const usd = (amount: string) => formatMoney({ amount, currency: 'USDT' });
const pct = (v: string | undefined) => (v ? `${new Decimal(v).toFixed().replace('.', ',')}%` : '—');
const param = (rules: Rule[], type: Rule['type'], key: string) => rules.find((r) => r.type === type)?.params[key];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
// "2028-01" → "enero de 2028"
const monthName = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} de ${ym.slice(0, 4)}`;
// Meta del sobre de ahorro del seed (USD 5.000)
const goalTarget = franciscoSeed().envelopes.find((e) => e.name === 'Ahorro')?.target ?? '0';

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

export default async function PerfilesPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const results = compareProfiles();

  return (
    <div className="min-h-dvh bg-belo-canvas font-sans">
      <header className="belo-band rounded-b-[2.5rem] px-5 pb-16 pt-4">
        <SiteNav active="reglas" />
        <div className="mx-auto mt-8 max-w-[1280px]">
        <p className="belo-eyebrow">Francisco · tres perfiles</p>
        <h1 className="belo-display mt-2 text-4xl text-white sm:text-5xl">
          Mismo día, <span className="text-belo-violet-text">tres maneras</span> de poner las reglas
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-white/70">
          A Francisco le llega un pago de {usd(SCENARIO.incomeUsdt)} con el dólar a {cop(INITIAL_FX.copPerUsdt)}. Más tarde el dólar
          sube a {cop(SCENARIO.highRate)}, contra un promedio de {cop(INITIAL_FX.avg30d)}. Mismo motor, mismas reglas; solo
          cambian sus números. Cada cifra sale del motor real, y nada se mueve sin que Francisco apruebe en Belo.
          Ver los perfiles no cambia nada; &ldquo;Usar este perfil&rdquo; copia sus números a tus reglas y lo puedes deshacer.
        </p>
        </div>
      </header>

      <main className="belo-sky -mt-8 px-5 pb-4 pt-12">
      <div className="mx-auto max-w-[1280px] space-y-5">

      {error && (
        <p role="alert" className="rounded border border-red-600/40 bg-red-600/10 p-3 text-sm">
          {error}
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {results.map(({ profile, rules, split, fx, end, projection }) => {
          const caps = capLimitsFromRules(rules);
          return (
            <section key={profile.id} className="belo-card space-y-3 p-5" aria-labelledby={`p-${profile.id}`}>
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

              <div className="space-y-2 rounded border p-3 text-sm">
                <p className="font-medium">Si cada mes pasa lo mismo</p>
                <table className="w-full text-xs">
                  <caption className="sr-only">Ahorro e impuestos apartados en dólares a 3, 6 y 12 meses</caption>
                  <thead>
                    <tr className="text-left opacity-60">
                      <th scope="col" className="font-normal">En</th>
                      <th scope="col" className="text-right font-normal">Ahorro</th>
                      <th scope="col" className="text-right font-normal">Impuestos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {projection.rows.map((r) => (
                      <tr key={r.months}>
                        <th scope="row" className="py-0.5 text-left font-normal">
                          {r.months} meses
                        </th>
                        <td className="text-right tabular-nums">{usd(r.saved)}</td>
                        <td className="text-right tabular-nums">{usd(r.tax)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="text-xs">
                  {projection.eta
                    ? `Llega a su meta de ${usd(goalTarget)} en ${projection.eta.months} meses: ${monthName(projection.eta.arrives)}.`
                    : split.status === 'frenada'
                      ? 'Con estos topes el reparto no se propone, así que no aparta nada hasta que los suba.'
                      : 'Con estas reglas no aparta nada para ahorro.'}
                </p>
              </div>

              <form action={applyProfileAction.bind(null, profile.id)}>
                <button
                  type="submit"
                  className="w-full rounded border px-3 py-2 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/10"
                >
                  Usar este perfil
                </button>
              </form>
            </section>
          );
        })}
      </div>

      <p className="text-xs opacity-70">
        Ejemplo con los datos de la demo; las tasas cambian. La proyección supone el mismo pago cada mes y que Francisco
        aprueba cada reparto: es una estimación, no una promesa. Francisco elige sus números en{' '}
        <Link href="/reglas" className="underline">
          Tus reglas
        </Link>
        .
      </p>
      </div>
      <SiteFooter />
      </main>
    </div>
  );
}
