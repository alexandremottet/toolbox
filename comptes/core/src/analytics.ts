import { BUILTIN_REGISTRY, type CategoryRegistry } from './categories';
import type { CategoryId, EnrichedOperation, LogoChoice, MerchantLabelKey, MerchantLookup } from './types';

export interface AnalysisFilter {
  accountIds?: string[];
  from?: string; // YYYY-MM-DD inclusive
  to?: string; // YYYY-MM-DD inclusive
}

export interface SubLabelTotal {
  label: string | null;
  total: number;
  count: number;
}

export interface CategoryTotal {
  category: CategoryId;
  total: number;
  count: number;
  subLabels: SubLabelTotal[];
  shareOfIncome: number;
  shareOfExpenses: number;
}

export interface MonthTotal {
  month: string; // YYYY-MM
  income: number;
  expenses: number;
  net: number;
  savingsRate: number;
  byCategory: Partial<Record<CategoryId, number>>;
}

export interface MerchantTotal {
  merchantKey: string;
  merchant: string;
  domain?: string;
  brandId?: string;
  labelKey?: MerchantLabelKey;
  labelParam?: string;
  lookup?: MerchantLookup;
  logo?: LogoChoice;
  category: CategoryId;
  total: number;
  count: number;
  average: number;
  shareOfIncome: number;
  first: string;
  last: string;
  byMonth: Record<string, number>;
}

export interface YearTotal {
  year: string;
  income: number;
  expenses: number;
  months: number;
  byCategory: Partial<Record<CategoryId, number>>;
}

export interface Analysis {
  from?: string;
  to?: string;
  count: number;
  income: number;
  expenses: number;
  net: number;
  savingsRate: number;
  internalOut: number;
  internalIn: number;
  months: string[];
  monthlyAvgIncome: number;
  monthlyAvgExpenses: number;
  incomeByCategory: CategoryTotal[];
  expensesByCategory: CategoryTotal[];
  byMonth: MonthTotal[];
  byYear: YearTotal[];
  byMerchant: MerchantTotal[];
  incomeByMerchant: MerchantTotal[];
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const ratio = (a: number, b: number) => (b > 0 ? a / b : 0);

/** Signed value in the op's own group: income positive, expense positive (refunds negative). */
export function opValue(op: Pick<EnrichedOperation, 'amount' | 'category'>, registry: CategoryRegistry = BUILTIN_REGISTRY): number {
  const g = registry.group(op.category);
  return g === 'income' ? op.amount : g === 'expense' ? -op.amount : 0;
}

export function filterOps(ops: EnrichedOperation[], f: AnalysisFilter = {}): EnrichedOperation[] {
  const accounts = f.accountIds?.length ? new Set(f.accountIds) : undefined;
  return ops.filter(
    (o) => o.visible && (!accounts || accounts.has(o.accountId)) && (!f.from || o.periodDate >= f.from) && (!f.to || o.periodDate <= f.to),
  );
}

function monthRange(first: string, last: string): string[] {
  const out: string[] = [];
  let [y, m] = first.split('-').map(Number) as [number, number];
  const [ly, lm] = last.split('-').map(Number) as [number, number];
  while (y < ly || (y === ly && m <= lm)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m++;
    if (m > 12) ((m = 1), y++);
  }
  return out;
}

export function analyze(all: EnrichedOperation[], filter: AnalysisFilter = {}, registry: CategoryRegistry = BUILTIN_REGISTRY): Analysis {
  const categoryGroup = registry.group;
  const ops = filterOps(all, filter);
  let income = 0;
  let expenses = 0;
  let internalOut = 0;
  let internalIn = 0;
  const cat = new Map<CategoryId, { total: number; count: number; subs: Map<string | null, SubLabelTotal> }>();
  const months = new Map<string, MonthTotal>();
  const merchantsByGroup = { income: new Map<string, MerchantTotal>(), expense: new Map<string, MerchantTotal>() };

  const dates = ops.map((o) => o.periodDate).sort();
  const span = dates.length ? monthRange(dates[0]!.slice(0, 7), dates[dates.length - 1]!.slice(0, 7)) : [];
  for (const m of span) months.set(m, { month: m, income: 0, expenses: 0, net: 0, savingsRate: 0, byCategory: {} });

  for (const op of ops) {
    const g = categoryGroup(op.category);
    const month = op.periodDate.slice(0, 7);
    const mt = months.get(month)!;
    if (g === 'neutral') {
      if (op.amount < 0) internalOut -= op.amount;
      else internalIn += op.amount;
      continue;
    }
    const v = opValue(op, registry);
    if (g === 'income') {
      income += v;
      mt.income += v;
    } else {
      expenses += v;
      mt.expenses += v;
    }
    mt.byCategory[op.category] = (mt.byCategory[op.category] ?? 0) + v;
    const c = cat.get(op.category) ?? { total: 0, count: 0, subs: new Map() };
    c.total += v;
    c.count++;
    const sl = op.subLabel ?? null;
    const sub = c.subs.get(sl) ?? { label: sl, total: 0, count: 0 };
    sub.total += v;
    sub.count++;
    c.subs.set(sl, sub);
    cat.set(op.category, c);

    {
      const merchants = merchantsByGroup[g];
      const mer = merchants.get(op.merchantKey) ?? {
        merchantKey: op.merchantKey,
        merchant: op.merchant,
        domain: op.domain,
        brandId: op.brandId,
        logo: op.logo,
        labelKey: op.labelKey,
        labelParam: op.labelParam,
        lookup: op.lookup,
        category: op.category,
        total: 0,
        count: 0,
        average: 0,
        shareOfIncome: 0,
        first: op.date,
        last: op.date,
        byMonth: {},
      };
      mer.total += v;
      mer.count++;
      if (op.date < mer.first) mer.first = op.date;
      if (op.date > mer.last) mer.last = op.date;
      mer.byMonth[month] = (mer.byMonth[month] ?? 0) + v;
      merchants.set(op.merchantKey, mer);
    }
  }

  const toTotals = (group: 'income' | 'expense'): CategoryTotal[] =>
    [...cat.entries()]
      .filter(([id]) => categoryGroup(id) === group)
      .map(([category, { total, count, subs }]) => ({
        category,
        total: r2(total),
        count,
        subLabels: [...subs.values()].map((x) => ({ ...x, total: r2(x.total) })).sort((a, b) => b.total - a.total),
        shareOfIncome: ratio(total, income),
        shareOfExpenses: ratio(total, expenses),
      }))
      .sort((a, b) => b.total - a.total);

  const byMonth = [...months.values()].map((m) => ({
    ...m,
    income: r2(m.income),
    expenses: r2(m.expenses),
    net: r2(m.income - m.expenses),
    savingsRate: ratio(m.income - m.expenses, m.income),
  }));

  const years = new Map<string, YearTotal>();
  for (const m of byMonth) {
    const y = m.month.slice(0, 4);
    const yt = years.get(y) ?? { year: y, income: 0, expenses: 0, months: 0, byCategory: {} };
    yt.income += m.income;
    yt.expenses += m.expenses;
    yt.months++;
    for (const [k, v] of Object.entries(m.byCategory) as [CategoryId, number][]) yt.byCategory[k] = (yt.byCategory[k] ?? 0) + v;
    years.set(y, yt);
  }

  const merchantTotals = (m: Map<string, MerchantTotal>) =>
    [...m.values()]
      .map((m) => ({ ...m, total: r2(m.total), average: r2(m.total / m.count), shareOfIncome: ratio(m.total, income) }))
      .sort((a, b) => b.total - a.total);

  const n = span.length || 1;
  return {
    from: filter.from ?? dates[0],
    to: filter.to ?? dates[dates.length - 1],
    count: ops.length,
    income: r2(income),
    expenses: r2(expenses),
    net: r2(income - expenses),
    savingsRate: ratio(income - expenses, income),
    internalOut: r2(internalOut),
    internalIn: r2(internalIn),
    months: span,
    monthlyAvgIncome: r2(income / n),
    monthlyAvgExpenses: r2(expenses / n),
    incomeByCategory: toTotals('income'),
    expensesByCategory: toTotals('expense'),
    byMonth,
    byYear: [...years.values()].sort((a, b) => a.year.localeCompare(b.year)),
    byMerchant: merchantTotals(merchantsByGroup.expense),
    incomeByMerchant: merchantTotals(merchantsByGroup.income),
  };
}
