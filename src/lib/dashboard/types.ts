// Tipos del resumen. Toda la plata va en pesos como string decimal ("350000.00"), nunca number.
import type { Category, SourceId } from './categories';

export type DashTx = {
  id: string;
  date: string; // ISO 8601 con hora de Colombia
  description: string;
  amount: string; // pesos
  kind: 'gasto' | 'ingreso';
  example?: boolean; // historial de ejemplo (no pasó en la demo)
};

export type ByCategory = Record<string, string>; // id de la categoría → pesos
export type BySource = Record<SourceId, string>;

export type MonthRow = {
  key: string; // "2026-03"
  label: string; // "mar"
  byCategory: ByCategory;
  spent: string;
  income: string;
  balance: string;
  budget: string;
  budgetLeft: string; // presupuesto − gasto (negativo si se pasó)
};

export type WeekRow = {
  n: number;
  start: string; // "2026-03-02"
  end: string;
  label: string; // "2–8 mar"
  byCategory: ByCategory;
  spent: string;
  income: string;
  savings: string;
};

export type IncomeRow = { key: string; label: string; bySource: BySource; total: string };

export type Share = { id: string; label: string; color: string; total: string; share: number };

export type Dashboard = {
  year: number;
  now: string;
  months: MonthRow[];
  weeks: WeekRow[];
  incomeMonths: IncomeRow[];
  categoriesYear: Share[];
  sourcesYear: Share[];
  totals: { byCategory: ByCategory; bySource: BySource };
  kpis: {
    income: string;
    spent: string;
    balance: string;
    savingsRate: number; // % del ingreso que quedó, una cifra decimal
    topCategory: { label: string; total: string } | null;
    avgMonthlySpend: string;
    savedByAgent: string;
    monthsOverBudget: number;
  };
  budget: string;
  movements: (DashTx & { category?: string; source?: SourceId; manual?: boolean })[];
  categories: Category[]; // las de Francisco, en el orden de las columnas
  exampleUntil: string; // hasta cuándo va el historial de ejemplo
};
