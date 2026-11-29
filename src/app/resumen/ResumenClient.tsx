'use client';
// Resumen del año (como Resumen.xlsx): cifras que cuentan hacia arriba, barras que crecen y pestañas con las
// mismas hojas del Excel. Todo el movimiento es CSS o requestAnimationFrame y se apaga con "menos movimiento".
import Link from 'next/link';
import { useLayoutEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { INCOME_SOURCES } from '@/lib/dashboard/categories';
import { moveMovementAction } from './actions';
import { pesos, pesosShort, percent } from '@/lib/dashboard/format';
import type { Dashboard } from '@/lib/dashboard/types';
import { axis, budgetUse, countUpValue, daysLeftInMonth, shortDate, TABS, weekTick, type TabId } from './view';

const MES_LARGO: Record<string, string> = {
  ene: 'enero', feb: 'febrero', mar: 'marzo', abr: 'abril', may: 'mayo', jun: 'junio',
  jul: 'julio', ago: 'agosto', sep: 'septiembre', oct: 'octubre', nov: 'noviembre', dic: 'diciembre',
};
const n = (s: string) => Number(s);

function reducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Cifra que sube de 0 a su valor al abrir la página. El lector de pantalla lee solo el valor final. */
function CountUp({ value, format, duration = 1100 }: { value: number; format: (v: number) => string; duration?: number }) {
  const [shown, setShown] = useState(value);
  useLayoutEffect(() => {
    if (reducedMotion()) return;
    let raf = 0;
    const start = performance.now();
    setShown(0);
    const tick = (now: number) => {
      const t = (now - start) / duration;
      setShown(countUpValue(value, t));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return (
    <>
      <span aria-hidden="true">{format(shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </>
  );
}

type Segment = { id: string; label: string; color: string; value: number };
type Column = { key: string; label: string; tick?: string; segments: Segment[]; total: number };

/** Barras apiladas en HTML (se ven nítidas en el celular). Al pasar o tocar una barra se ve su detalle. */
function BarChart({
  columns,
  line,
  height = 220,
  dense = false,
  title,
}: {
  columns: Column[];
  line?: { value: number; label: string };
  height?: number;
  dense?: boolean;
  title: string;
}) {
  const [active, setActive] = useState(columns.length - 1);
  const { top, ticks } = axis(Math.max(line?.value ?? 0, ...columns.map((c) => c.total)));
  const sel = columns[active] ?? columns.at(-1);
  return (
    <figure aria-label={title}>
      <div className="flex gap-2" style={{ height }}>
        <div className="relative w-12 shrink-0 text-right text-[10px] text-belo-faint" aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(t / top) * 100}%` }}>
              {pesosShort(t)}
            </span>
          ))}
        </div>
        <div className="relative flex-1">
          {ticks.map((t) => (
            <span key={t} aria-hidden="true" className="absolute inset-x-0 border-t border-white/[0.06]" style={{ bottom: `${(t / top) * 100}%` }} />
          ))}
          {line && (
            <span
              aria-hidden="true"
              className="dash-line absolute inset-x-0 z-10 border-t-2 border-dashed border-belo-warn/80"
              style={{ bottom: `${(line.value / top) * 100}%` }}
            >
              <span className="absolute -top-5 right-0 rounded-full bg-belo-night px-2 text-[10px] font-semibold text-belo-warn">
                {line.label}
              </span>
            </span>
          )}
          <div className={`absolute inset-0 flex items-end ${dense ? 'gap-[2px]' : 'gap-1.5 sm:gap-3'}`}>
            {columns.map((c, i) => (
              <button
                key={c.key}
                type="button"
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onClick={() => setActive(i)}
                aria-pressed={i === active}
                aria-label={`${c.label}: ${pesos(c.total)}`}
                className="group flex h-full min-w-0 flex-1 flex-col justify-end rounded-t-md focus-visible:outline-offset-2"
              >
                <span
                  className={`dash-bar flex w-full flex-col-reverse overflow-hidden ${dense ? 'rounded-t-sm' : 'rounded-t-lg'} transition-opacity duration-200 ${
                    i === active ? 'opacity-100' : 'opacity-60 group-hover:opacity-90'
                  }`}
                  style={{ height: `${(c.total / top) * 100}%`, animationDelay: `${Math.min(i, 30) * (dense ? 18 : 45)}ms` }}
                >
                  {c.segments.map((s) =>
                    s.value > 0 ? <span key={s.id} className="block w-full shrink-0" style={{ height: `${(s.value / c.total) * 100}%`, background: s.color }} /> : null,
                  )}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className={`ml-14 mt-2 flex text-center text-[10px] text-belo-faint ${dense ? 'gap-[2px]' : 'gap-1.5 sm:gap-3'}`} aria-hidden="true">
        {columns.map((c) => (
          <span key={c.key} className="min-w-0 flex-1 overflow-visible whitespace-nowrap">
            {dense ? (c.tick ?? '') : (c.tick ?? c.label)}
          </span>
        ))}
      </div>
      {sel && (
        <figcaption key={sel.key} className="belo-pop mt-4 rounded-2xl bg-white/[0.03] p-4" aria-live="polite">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-semibold text-belo-ink">{sel.label}</p>
            <p className="text-lg font-bold text-belo-ink">{pesos(sel.total)}</p>
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {[...sel.segments]
              .filter((s) => s.value > 0)
              .sort((a, b) => b.value - a.value)
              .map((s) => (
                <li key={s.id} className="flex items-center gap-1.5 text-belo-body">
                  <span className="size-2 rounded-full" style={{ background: s.color }} />
                  {s.label} <span className="text-belo-ink">{pesos(s.value)}</span>
                </li>
              ))}
          </ul>
        </figcaption>
      )}
    </figure>
  );
}

/** Dona de participación: cada arco se dibuja al aparecer. */
function Donut({ items, center, sub }: { items: Segment[]; center: ReactNode; sub: string }) {
  const R = 70;
  const C = 2 * Math.PI * R;
  const total = items.reduce((a, b) => a + b.value, 0);
  let acc = 0;
  return (
    <div className="relative mx-auto size-48 shrink-0">
      <svg viewBox="0 0 180 180" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="90" cy="90" r={R} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="22" />
        {total > 0 &&
          items.map((it, i) => {
            const len = (it.value / total) * C;
            const gap = len > 4 ? 2 : 0;
            const el = (
              <circle
                key={it.id}
                className="dash-arc"
                cx="90"
                cy="90"
                r={R}
                fill="none"
                stroke={it.color}
                strokeWidth="22"
                strokeDasharray={`${Math.max(0, len - gap)} ${C}`}
                strokeDashoffset={-acc}
                style={{ '--c': C, animationDelay: `${150 + i * 90}ms` } as CSSProperties}
              />
            );
            acc += len;
            return el;
          })}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <p className="text-xl font-bold text-belo-ink">{center}</p>
        <p className="belo-label mt-0.5">{sub}</p>
      </div>
    </div>
  );
}

function Legend({ items }: { items: Segment[] }) {
  const total = items.reduce((a, b) => a + b.value, 0);
  return (
    <ul className="w-full space-y-2 text-sm">
      {items
        .filter((s) => s.value > 0)
        .map((s, i) => (
          <li key={s.id} className="dash-legend flex items-center gap-2" style={{ animationDelay: `${200 + i * 60}ms` }}>
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
            <span className="flex-1 text-belo-body">{s.label}</span>
            <span className="font-semibold text-belo-ink">{pesos(s.value)}</span>
            <span className="w-12 text-right text-xs text-belo-faint">{percent(Math.round((s.value / total) * 1000) / 10)}</span>
          </li>
        ))}
    </ul>
  );
}

/** Tabla con fila de totales; en el celular se desliza de lado. Las celdas negativas van en rojo. */
function Table({ head, rows, total, caption }: { head: string[]; rows: string[][]; total?: string[]; caption: string }) {
  const cell = (v: string, i: number, bold = false) => (
    <td
      key={i}
      className={`whitespace-nowrap px-3 py-2 ${i === 0 ? 'sticky left-0 bg-belo-card text-left text-belo-ink' : 'text-right'} ${
        v.startsWith('-') ? 'text-belo-error' : v === '–' ? 'text-belo-faint' : i === 0 ? '' : 'text-belo-body'
      } ${bold ? 'font-bold !text-belo-ink' : ''}`}
    >
      {v}
    </td>
  );
  return (
    <div className="belo-noscroll -mx-6 mt-6 overflow-x-auto px-6">
      <table className="w-full min-w-max border-collapse text-xs sm:text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-white/10 text-belo-faint">
            {head.map((h, i) => (
              <th key={h} scope="col" className={`whitespace-nowrap px-3 py-2 font-medium ${i === 0 ? 'sticky left-0 bg-belo-card text-left' : 'text-right'}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, k) => (
            <tr key={k} className="border-b border-white/[0.05] hover:bg-white/[0.02]">
              {r.map((v, i) => cell(v, i))}
            </tr>
          ))}
        </tbody>
        {total && (
          <tfoot>
            <tr className="border-t border-white/15">{total.map((v, i) => cell(v, i, true))}</tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

const cellMoney = (v: string) => (n(v) === 0 ? '–' : pesos(v));

function Kpi({ label, value, format, accent, note }: { label: string; value: number; format: (v: number) => string; accent: string; note?: string }) {
  return (
    <div className="belo-card relative overflow-hidden p-5">
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: accent }} aria-hidden="true" />
      <p className="belo-label">{label}</p>
      <p className="mt-2 text-2xl font-bold tracking-tight text-belo-ink sm:text-[1.7rem]">
        <CountUp value={value} format={format} />
      </p>
      {note && <p className="mt-1 text-xs text-belo-faint">{note}</p>}
    </div>
  );
}

/** Cambia la categoría de un movimiento: se guarda al elegir (o con el botón si no hay JavaScript). */
function MoveCategory({ id, description, value, categories }: { id: string; description: string; value: string; categories: Dashboard['categories'] }) {
  return (
    <form action={moveMovementAction} className="inline-flex items-center">
      <input type="hidden" name="tx" value={id} />
      <label htmlFor={`cat-${id}`} className="sr-only">
        Categoría de {description}
      </label>
      <select
        id={`cat-${id}`}
        name="category"
        defaultValue={value}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="-my-1 cursor-pointer rounded-full border border-transparent bg-transparent py-0.5 pl-1 pr-1 text-xs text-belo-faint transition hover:border-white/15 hover:text-belo-ink focus-visible:text-belo-ink"
      >
        {categories.map((c) => (
          <option key={c.id} value={c.id} className="bg-belo-card text-belo-ink">
            {c.label}
          </option>
        ))}
      </select>
      <noscript>
        <button type="submit" className="ml-1 underline">
          Mover
        </button>
      </noscript>
    </form>
  );
}

export function ResumenClient({ d }: { d: Dashboard }) {
  const [tab, setTab] = useState<TabId>('mensual');
  const [allWeeks, setAllWeeks] = useState(false);
  const k = d.kpis;
  const budget = n(d.budget);
  const current = d.months.at(-1);
  const use = current ? budgetUse(n(current.spent), budget) : null;
  const daysLeft = daysLeftInMonth(d.now.slice(0, 10));
  const catSegments = (byCategory: Record<string, string>): Segment[] =>
    d.categories.map((c) => ({ id: c.id, label: c.label, color: c.color, value: n(byCategory[c.id]) }));
  // El historial de ejemplo llega hasta el día antes de exampleUntil
  const exampleDay = shortDate(new Date(Date.parse(d.exampleUntil) - 86_400_000 + 5 * 3_600_000).toISOString());

  return (
    <>
      <p className="rounded-2xl border border-belo-violet-text/20 bg-belo-violet-soft/40 p-4 text-sm text-belo-body">
        Lo marcado como <strong className="text-belo-ink">ejemplo</strong> es un historial ficticio hasta el {exampleDay}, para que el
        resumen tenga un año completo. Lo marcado como <strong className="text-belo-mint-ink">Demo</strong> viene del Belo simulado: simula
        un gasto en el{' '}
        <Link href="/panel" className="font-semibold text-belo-violet-text underline-offset-2 hover:underline">
          panel
        </Link>{' '}
        y aparece aquí.
      </p>

      {/* Indicadores del año */}
      <section aria-label="Indicadores del año" className="grid grid-cols-1 gap-4 lg:grid-cols-[1.3fr_2fr]">
        <div className="belo-feature dash-glow rounded-3xl p-6">
          <p className="belo-label !text-white/70">Balance del año</p>
          <p className="mt-2 text-4xl font-bold tracking-tight text-white sm:text-5xl">
            <CountUp value={n(k.balance)} format={pesos} duration={1400} />
          </p>
          <p className="mt-1 text-sm text-white/70">
            Ingresos {pesos(k.income)} menos gastos {pesos(k.spent)}
          </p>
          <div className="mt-5 flex items-center justify-between text-sm">
            <span className="text-white/80">Tasa de ahorro</span>
            <span className="font-bold text-belo-mint">
              <CountUp value={k.savingsRate} format={(v) => percent(Math.round(v * 10) / 10)} />
            </span>
          </div>
          <div className="belo-bar mt-2" role="img" aria-label={`Tasa de ahorro ${percent(k.savingsRate)}`}>
            <span style={{ width: `${Math.max(0, Math.min(100, k.savingsRate))}%` }} />
          </div>
          {k.topCategory && (
            <p className="mt-5 text-sm text-white/80">
              Donde más se fue la plata: <strong className="text-white">{k.topCategory.label}</strong> ({pesos(k.topCategory.total)})
            </p>
          )}
        </div>
        <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2">
          <Kpi label="Ingresos" value={n(k.income)} format={pesos} accent="#3ddc97" note="Pagos, proyectos y rendimientos" />
          <Kpi label="Gastos" value={n(k.spent)} format={pesos} accent="#8b5cf6" note={`${pesos(k.avgMonthlySpend)} al mes en promedio`} />
          <Kpi label="Apartado por el agente" value={n(k.savedByAgent)} format={pesos} accent="#00ffa3" note="Operaciones que aprobaste" />
          <Kpi
            label="Meses sobre el presupuesto"
            value={k.monthsOverBudget}
            format={(v) => `${Math.round(v)} de ${d.months.length}`}
            accent={k.monthsOverBudget > 0 ? '#f5a524' : '#3ddc97'}
            note={`Presupuesto de ${pesos(d.budget)} al mes`}
          />
        </div>
      </section>

      {/* Pestañas: las hojas de Resumen.xlsx */}
      <section className="belo-card min-w-0 p-6" aria-label="Detalle del resumen">
        <div role="tablist" aria-label="Vista del resumen" className="grid grid-cols-2 gap-1 rounded-3xl bg-belo-canvas p-1 text-center text-sm font-semibold sm:grid-cols-4 sm:rounded-full">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls="panel-resumen"
              onClick={() => setTab(t.id)}
              className={`rounded-full px-2 py-1.5 transition-colors ${tab === t.id ? 'bg-belo-violet text-white' : 'text-belo-muted hover:text-belo-ink'}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div key={tab} id="panel-resumen" role="tabpanel" aria-labelledby={`tab-${tab}`} className="dash-panel mt-6">
          {tab === 'mensual' && (
            <>
              <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[2fr_1fr]">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-belo-ink">Gasto por mes y categoría</h2>
                  <p className="mb-6 text-sm">La línea punteada es tu presupuesto del mes. Toca una barra para ver el detalle.</p>
                  <BarChart
                    title="Gasto por mes, apilado por categoría"
                    line={{ value: budget, label: `Presupuesto ${pesosShort(budget)}` }}
                    columns={d.months.map((m) => ({
                      key: m.key,
                      label: `${MES_LARGO[m.label]} ${d.year}`,
                      tick: m.label,
                      segments: catSegments(m.byCategory),
                      total: n(m.spent),
                    }))}
                  />
                </div>
                <div className="flex min-w-0 flex-col items-center gap-6">
                  <Donut
                    items={d.categoriesYear.map((c) => ({ id: c.id, label: c.label, color: c.color, value: n(c.total) }))}
                    center={pesosShort(k.spent)}
                    sub="gasto del año"
                  />
                  <Legend items={d.categoriesYear.map((c) => ({ id: c.id, label: c.label, color: c.color, value: n(c.total) }))} />
                </div>
              </div>
              <Table
                caption="Resumen mensual por categoría"
                head={['Mes', ...d.categories.map((c) => c.label), 'Total gasto', 'Ingreso', 'Balance']}
                rows={d.months.map((m) => [
                  `${m.label} ${d.year}`,
                  ...d.categories.map((c) => cellMoney(m.byCategory[c.id])),
                  pesos(m.spent),
                  pesos(m.income),
                  pesos(m.balance),
                ])}
                total={['Total', ...d.categories.map((c) => cellMoney(d.totals.byCategory[c.id])), pesos(k.spent), pesos(k.income), pesos(k.balance)]}
              />
            </>
          )}

          {tab === 'semanal' && (
            <>
              <h2 className="text-lg font-bold text-belo-ink">Gasto por semana</h2>
              <p className="mb-6 text-sm">Semanas de lunes a domingo, desde la primera del año hasta esta.</p>
              <BarChart
                title="Gasto por semana, apilado por categoría"
                dense
                height={200}
                columns={d.weeks.map((w) => ({
                  key: w.start,
                  label: `Semana ${w.n} · ${w.label}`,
                  tick: weekTick(w.start, w.end),
                  segments: catSegments(w.byCategory),
                  total: n(w.spent),
                }))}
              />
              <Table
                caption="Resumen semanal"
                head={['Semana', 'Fechas', ...d.categories.map((c) => c.label), 'Gasto', 'Ingreso', 'Ahorro bruto']}
                rows={[...d.weeks]
                  .reverse()
                  .slice(0, allWeeks ? undefined : 8)
                  .map((w) => [
                    String(w.n),
                    w.label,
                    ...d.categories.map((c) => cellMoney(w.byCategory[c.id])),
                    pesos(w.spent),
                    cellMoney(w.income),
                    pesos(w.savings),
                  ])}
              />
              {d.weeks.length > 8 && (
                <button type="button" onClick={() => setAllWeeks((v) => !v)} className="belo-btn belo-btn-ghost mt-4">
                  {allWeeks ? 'Ver solo las últimas 8' : `Ver las ${d.weeks.length} semanas`}
                </button>
              )}
            </>
          )}

          {tab === 'ingresos' && (
            <>
              <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[2fr_1fr]">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-belo-ink">Ingresos por mes y fuente</h2>
                  <p className="mb-6 text-sm">Los pagos en dólares se pasan a pesos con la tasa de ese mes.</p>
                  <BarChart
                    title="Ingresos por mes, apilados por fuente"
                    columns={d.incomeMonths.map((m) => ({
                      key: m.key,
                      label: `${MES_LARGO[m.label]} ${d.year}`,
                      tick: m.label,
                      segments: INCOME_SOURCES.map((s) => ({ id: s.id, label: s.label, color: s.color, value: n(m.bySource[s.id]) })),
                      total: n(m.total),
                    }))}
                  />
                </div>
                <div className="flex min-w-0 flex-col items-center gap-6">
                  <Donut
                    items={d.sourcesYear.map((s) => ({ id: s.id, label: s.label, color: s.color, value: n(s.total) }))}
                    center={pesosShort(k.income)}
                    sub="ingreso del año"
                  />
                  <Legend items={d.sourcesYear.map((s) => ({ id: s.id, label: s.label, color: s.color, value: n(s.total) }))} />
                </div>
              </div>
              <Table
                caption="Ingresos por fuente"
                head={['Mes', ...INCOME_SOURCES.map((s) => s.label), 'Ingreso total']}
                rows={d.incomeMonths.map((m) => [`${m.label} ${d.year}`, ...INCOME_SOURCES.map((s) => cellMoney(m.bySource[s.id])), pesos(m.total)])}
                total={['Total', ...INCOME_SOURCES.map((s) => cellMoney(d.totals.bySource[s.id])), pesos(k.income)]}
              />
            </>
          )}

          {tab === 'presupuesto' && (
            <>
              <h2 className="text-lg font-bold text-belo-ink">Presupuesto del mes</h2>
              <p className="text-sm">
                {pesos(d.budget)} al mes: lo que tu regla de reparto pasa a pesos. Se cambia en{' '}
                <Link href="/reglas" className="font-semibold text-belo-violet-text hover:underline">
                  Reglas
                </Link>
                .
              </p>
              {current && use && (
                <div className={`mt-5 rounded-2xl border p-5 ${use.over ? 'border-belo-error/40 bg-belo-error/10' : 'border-belo-mint/25 bg-belo-mint-soft'}`}>
                  <p className="belo-label">{MES_LARGO[current.label]} · va el {percent(use.pct)}</p>
                  <p className="mt-1 text-2xl font-bold text-belo-ink">
                    {use.over ? `Te pasaste ${pesos(-use.left)}` : `Te quedan ${pesos(use.left)}`}
                  </p>
                  <p className="mt-1 text-sm">
                    Llevas {pesos(current.spent)} de {pesos(d.budget)}.{' '}
                    {!use.over && daysLeft > 0 && `Son unos ${pesos(Math.floor(use.left / daysLeft))} por día los ${daysLeft} días que faltan.`}
                  </p>
                </div>
              )}
              <ul className="mt-6 space-y-3">
                {[...d.months].reverse().map((m, i) => {
                  const u = budgetUse(n(m.spent), budget);
                  return (
                    <li key={m.key} className="grid grid-cols-[3.5rem_1fr_auto] items-center gap-3 text-sm">
                      <span className="text-belo-body">
                        {m.label} {String(d.year).slice(2)}
                      </span>
                      <span className="relative h-2.5 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${MES_LARGO[m.label]}: ${percent(u.pct)} del presupuesto`}>
                        <span
                          className="dash-fill absolute inset-y-0 left-0 rounded-full"
                          style={{
                            width: `${Math.min(100, u.pct)}%`,
                            background: u.over ? 'linear-gradient(90deg,#f5a524,#ff6b6b)' : 'linear-gradient(90deg,#5818d7,#00ffa3)',
                            animationDelay: `${i * 50}ms`,
                          }}
                        />
                      </span>
                      <span className={`w-28 text-right font-semibold ${u.over ? 'text-belo-error' : 'text-belo-ink'}`}>
                        {pesos(u.left)}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-xs text-belo-faint">A la derecha, lo que quedó disponible (en rojo, lo que se pasó).</p>
            </>
          )}
        </div>
      </section>

      {/* Últimos movimientos */}
      <section id="movimientos" className="belo-card scroll-mt-24 p-6" aria-label="Últimos movimientos">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold text-belo-ink">Últimos movimientos</h2>
          <p className="text-xs text-belo-faint">¿Uno quedó en la categoría que no es? Cámbialo aquí. Todos están en el Excel (hojas Gastos e Ingresos).</p>
        </div>
        <ul className="mt-4 divide-y divide-white/[0.06]">
          {d.movements.map((m, i) => {
            const cat = m.category ? d.categories.find((c) => c.id === m.category) : INCOME_SOURCES.find((s) => s.id === m.source);
            return (
              <li key={m.id} className="dash-legend flex items-center gap-3 py-3" style={{ animationDelay: `${i * 40}ms` }}>
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white/[0.05]">
                  <span className="size-2.5 rounded-full" style={{ background: cat?.color }} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-belo-ink">{m.description}</span>
                  <span className="flex flex-wrap items-center gap-x-1 text-xs text-belo-faint">
                    {shortDate(m.date)} ·{' '}
                    {m.kind === 'gasto' ? <MoveCategory id={m.id} description={m.description} value={m.category ?? ''} categories={d.categories} /> : cat?.label}
                    {m.manual ? ' · movido a mano' : ''}
                    {m.example ? ' · ejemplo' : ''}
                  </span>
                </span>
                {!m.example && <span className="belo-chip belo-chip-mint">Demo</span>}
                <span className={`text-sm font-semibold ${m.kind === 'ingreso' ? 'text-belo-mint-ink' : 'text-belo-ink'}`}>
                  {m.kind === 'ingreso' ? '+' : '-'}
                  {pesos(m.amount)}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
