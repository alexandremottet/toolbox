import type { Analysis, CategoryTotal, MerchantTotal } from '@toolbox/comptes-core';
import { memo, useMemo } from 'react';
import { Bar, CartesianGrid, Cell, ComposedChart, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CategoryDot } from '../../entities/category/CategoryIcon';
import { MerchantLine } from '../../entities/merchant/MerchantLine';
import { Card } from '../../shared/ui/Card';
import { AXIS_TICK, GRID } from '../../shared/ui/chart';
import { Kpi } from '../../shared/ui/Kpi';
import { ProgressBar } from '../../shared/ui/ProgressBar';
import { useI18n } from '../../shared/i18n';
import { useCategories } from '../../entities/category/categories';
import { useFormat } from '../../shared/lib/format';
import { merchantName } from '../../entities/merchant/merchant';
import { countRender } from '../../shared/lib/renderCount';

export const OverviewView = memo(function OverviewView({
  analysis: a,
  onEditLogo,
}: {
  analysis: Analysis;
  onEditLogo: (m: MerchantTotal) => void;
}) {
  countRender('OverviewView');
  const { t } = useI18n();
  const f = useFormat();
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label={t('kpi.income')} value={f.eur(a.income)} hint={t('kpi.perMonth', { v: f.eur(a.monthlyAvgIncome) })} />
        <Kpi
          label={t('kpi.expenses')}
          value={f.eur(a.expenses)}
          hint={`${t('kpi.ofIncome', { p: f.pct(a.income ? a.expenses / a.income : 0) })} · ${t('kpi.perMonth', { v: f.eur(a.monthlyAvgExpenses) })}`}
        />
        <Kpi
          label={t('kpi.net')}
          value={f.eur(a.net)}
          tone={a.net >= 0 ? 'good' : 'bad'}
          hint={t('kpi.savingsRate', { p: f.pct(a.savingsRate) })}
        />
        <Kpi
          label={t('kpi.internal')}
          value={f.eur(a.internalOut - a.internalIn)}
          hint={t('kpi.internalHint', { out: f.eur(a.internalOut), in: f.eur(a.internalIn) })}
        />
      </div>
      <MonthlyChart analysis={a} />
      <div className="grid gap-4 lg:grid-cols-5">
        <Card title={t('overview.byCategory')} className="lg:col-span-3">
          <CategoryBreakdown totals={a.expensesByCategory} />
          <p className="mt-3 text-xs text-slate-500">{t('overview.relative')}</p>
        </Card>
        <Card title={t('overview.topBrands')} className="lg:col-span-2">
          <ul className="grid gap-2">
            {a.byMerchant.slice(0, 10).map((m) => (
              <li key={m.merchantKey}>
                <MerchantLine
                  name={merchantName(m, t)}
                  category={m.category}
                  domain={m.domain}
                  logo={m.logo}
                  subtitle={t('brands.ops', { n: m.count })}
                  onLogoClick={() => onEditLogo(m)}
                  right={
                    <div className="text-right">
                      <div className="text-sm font-medium tabular-nums">{f.eur(m.total)}</div>
                      <div className="text-xs text-slate-500 tabular-nums">{f.pct(m.shareOfIncome)}</div>
                    </div>
                  }
                />
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
});

const MonthlyChart = memo(function MonthlyChart({ analysis: a }: { analysis: Analysis }) {
  countRender('MonthlyChart');
  const { t } = useI18n();
  const f = useFormat();
  const income = t('chart.income');
  const expenses = t('chart.expenses');
  const rate = t('chart.savingsRate');
  const data = useMemo(
    () =>
      a.byMonth.map((m) => ({
        month: f.month(m.month),
        [income]: m.income,
        [expenses]: m.expenses,
        [rate]: m.income > 0 ? Math.max(-100, Math.min(100, Math.round(m.savingsRate * 1000) / 10)) : null,
      })),
    [a.byMonth, f, income, expenses, rate],
  );
  return (
    <Card title={t('overview.monthly')}>
      <div className="h-72 text-slate-500">
        <ResponsiveContainer>
          <ComposedChart data={data} margin={{ left: 0, right: 0, top: 8 }}>
            <CartesianGrid {...GRID} />
            <XAxis dataKey="month" tick={AXIS_TICK} tickLine={false} axisLine={false} />
            <YAxis yAxisId="eur" tick={AXIS_TICK} tickFormatter={f.eurCompact} tickLine={false} axisLine={false} width={60} />
            <YAxis
              yAxisId="pct"
              domain={[-100, 100]}
              orientation="right"
              tick={AXIS_TICK}
              tickFormatter={(v: number) => `${v}%`}
              tickLine={false}
              axisLine={false}
              width={44}
            />
            <Tooltip formatter={(v, name) => (name === rate ? `${String(v)}%` : f.eur(Number(v)))} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar yAxisId="eur" dataKey={income} fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={28} />
            <Bar yAxisId="eur" dataKey={expenses} fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={28} />
            <Line yAxisId="pct" dataKey={rate} stroke="#8b5cf6" strokeWidth={2} dot={false} type="monotone" connectNulls />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
});

const DONUT_SLICES = 9;

/** Expense donut; memoised and animated once, otherwise every background update replays the animation. */
const CategoryBreakdown = memo(function CategoryBreakdown({ totals: all }: { totals: CategoryTotal[] }) {
  countRender('CategoryBreakdown');
  const { t } = useI18n();
  const f = useFormat();
  const cats = useCategories();
  const totals = useMemo(() => all.filter((c) => c.total > 0), [all]);
  const donut = useMemo(() => {
    const rest = totals.slice(DONUT_SLICES).reduce((s, c) => s + c.total, 0);
    return [
      ...totals
        .slice(0, DONUT_SLICES)
        .map((c) => ({ key: c.category, label: cats.get(c.category).label, color: cats.get(c.category).color, total: c.total })),
      ...(rest > 0 ? [{ key: '__rest', label: t('overview.others'), color: '#9ca3af', total: rest }] : []),
    ];
  }, [totals, cats, t]);
  const max = totals[0]?.shareOfExpenses || 1;
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[220px_1fr]">
      <div className="h-56">
        <ResponsiveContainer>
          <PieChart>
            <Pie
              data={donut}
              dataKey="total"
              nameKey="label"
              innerRadius="58%"
              outerRadius="95%"
              paddingAngle={2}
              stroke="none"
              animationDuration={400}
            >
              {donut.map((d) => (
                <Cell key={d.key} fill={d.color} />
              ))}
            </Pie>
            <Tooltip formatter={(v) => f.eur(Number(v))} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="grid gap-2 text-sm">
        {totals.slice(0, 10).map((c) => (
          <li key={c.category} className="grid grid-cols-[1fr_auto_auto] items-center gap-x-3 gap-y-1">
            <span className="flex items-center gap-2 truncate">
              <CategoryDot category={c.category} />
              {cats.get(c.category).label}
            </span>
            <span className="tabular-nums">{f.eur(c.total)}</span>
            <span className="w-14 text-right text-xs text-slate-500 tabular-nums">{f.pct(c.shareOfIncome)}</span>
            <div className="col-span-3">
              <ProgressBar value={c.shareOfExpenses / max} color={cats.get(c.category).color} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
});
