// H-70 Tus reglas: qué revisa, qué propone, qué siempre pregunta y qué no hace el agente, con los
// números reales de Laura. Solo lectura. Lee de lo que ya está en main (reglas, pagos fijos y tasa de
// Belo) dentro de withDemoState, así cada sesión ve su propia Laura (D16).
import Link from 'next/link';
import { getBelo, LAURA_ID } from '@/lib/belo';
import { withDemoState } from '@/lib/db/demo-state';
import { lauraBills, lauraRules } from '@/lib/orchestrator';
import { describeRules, type RulesView } from '@/lib/rules/describe';

export const dynamic = 'force-dynamic';

const SECTIONS: { key: keyof RulesView; title: string; tone: string }[] = [
  { key: 'revisa', title: 'Lo que revisa', tone: 'border-black/15 dark:border-white/20' },
  { key: 'propone', title: 'Lo que te propone', tone: 'border-black/15 dark:border-white/20' },
  { key: 'pregunta', title: 'Lo que siempre te pregunta', tone: 'border-blue-600/40 bg-blue-600/5' },
  { key: 'noHace', title: 'Lo que el agente no hace', tone: 'border-red-600/40 bg-red-600/5' },
];

export default async function ReglasPage() {
  const view = await withDemoState(async () => {
    // Si Belo no responde la tasa, la pantalla sigue sin esa línea
    const fx = await getBelo()
      .getFxRate(LAURA_ID)
      .catch(() => null);
    return describeRules({ rules: lauraRules(LAURA_ID), bills: lauraBills(LAURA_ID), fx });
  });

  return (
    <main className="mx-auto max-w-md space-y-5 p-5 font-sans">
      <header className="space-y-1">
        <p className="text-xs uppercase tracking-wide opacity-60">Laura · agente de ahorro</p>
        <h1 className="text-2xl font-semibold">Tus reglas</h1>
        <p className="text-sm opacity-80">
          Esto es lo que tu agente hace con tu plata, con tus números de hoy. Nada se mueve sin que lo apruebes en Belo.
        </p>
      </header>

      {SECTIONS.map(({ key, title, tone }) =>
        view[key].length === 0 ? null : (
          <section key={key} className={`space-y-2 rounded-lg border p-4 ${tone}`} aria-labelledby={`sec-${key}`}>
            <h2 id={`sec-${key}`} className="font-semibold">
              {title}
            </h2>
            <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
              {view[key].map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        ),
      )}

      <Link href="/chat" className="block text-center text-sm underline">
        Ir al chat
      </Link>
    </main>
  );
}
