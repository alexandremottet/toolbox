import type { Analysis, CategoryId, CategoryTotal, MerchantTotal, YearTotal } from '@toolbox/comptes-core';
import { Pencil, Plus } from 'lucide-react';
import { memo, useCallback, useMemo } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CategoryIcon } from '../../entities/category/CategoryIcon';
import { CategorySelect } from '../../entities/category/CategorySelect';
import { MerchantLine } from '../../entities/merchant/MerchantLine';
import { Card } from '../../shared/ui/Card';
import { AXIS_TICK, GRID } from '../../shared/ui/chart';
import { IconButton } from '../../shared/ui/IconButton';
import { ProgressBar } from '../../shared/ui/ProgressBar';
import { Segmented } from '../../shared/ui/Segmented';
import { Sparkline } from '../../shared/ui/Sparkline';
import { useI18n } from '../../shared/i18n';
import { useCategories } from '../../entities/category/categories';
import { useFormat } from '../../shared/lib/format';
import { merchantName } from '../../entities/merchant/merchant';
import { countRender } from '../../shared/lib/renderCount';
import type { MerchantActions } from '../../entities/merchant/types';

export type CatMode = 'eur' | 'pct';
export type CatSide = 'expense' | 'income';

const totalsOf = (a: Analysis, side: CatSide) => (side === 'income' ? a.incomeByCategory : a.expensesByCategory);

interface Props {
  analysis: Analysis;
  mode: CatMode;
  side: CatSide;
  selected?: CategoryId;
  actions: MerchantActions;
  /** Manual per-merchant categories. */
  categoryOverrides: Record<string, CategoryId>;
  onMode: (m: CatMode) => void;
  onSide: (s: CatSide) => void;
  onSelect: (c: CategoryId) => void;
  onNewCategory: () => void;
  onEditCategory: (c: CategoryId) => void;
}

const STACKED = 8;

export function CategoriesView({
  analysis: a,
  mode,
  side,
  selected,
  actions,
  categoryOverrides,
  onMode,
  onSide,
  onSelect,
  onNewCategory,
  onEditCategory,
}: Props) {
  countRender('CategoriesView');
  const { t } = useI18n();
  const cats = useMemo(() => totalsOf(a, side).filter((c) => c.total !== 0), [a, side]);
  const current = selected && cats.some((c) => c.category === selected) ? selected : cats[0]?.category;
  const scale = useCallback((v: number, income: number) => (mode === 'pct' ? (income > 0 ? (v / income) * 100 : 0) : v), [mode]);
  return (
    <div className="grid items-start gap-4 3xl:grid-cols-2">
      <div className="grid gap-4">
        <Card
          title={t('cat.progression')}
          actions={
            <>
              <Segmented<CatSide>
                value={side}
                onChange={onSide}
                options={[
                  { value: 'expense', label: t('cat.side.expense') },
                  { value: 'income', label: t('cat.side.income') },
                ]}
              />
              <Segmented<CatMode>
                value={mode}
                onChange={onMode}
                options={[
                  { value: 'eur', label: t('mode.eur') },
                  { value: 'pct', label: t('mode.pct') },
                ]}
              />
            </>
          }
        >
          <StackChart analysis={a} side={side} mode={mode} scale={scale} />
        </Card>
        <Card
          title={t('cat.table')}
          actions={
            <button className="btn" onClick={onNewCategory}>
              <Plus className="h-4 w-4" /> {t('cat.new')}
            </button>
          }
        >
          <CategoryTable totals={cats} analysis={a} side={side} selected={current} onSelect={onSelect} onEdit={onEditCategory} />
        </Card>
      </div>
      {current && (
        <CategoryDetail
          category={current}
          total={cats.find((c) => c.category === current)!}
          analysis={a}
          side={side}
          mode={mode}
          scale={scale}
          actions={actions}
          categoryOverrides={categoryOverrides}
        />
      )}
    </div>
  );
}

interface ChartProps {
  analysis: Analysis;
  side: CatSide;
  mode: CatMode;
  scale: (v: number, income: number) => number;
}

const StackChart = memo(function StackChart({ analysis: a, side, mode, scale }: ChartProps) {
  countRender('StackChart');
  const { t } = useI18n();
  const f = useFormat();
  const cats = useCategories();
  const totals = totalsOf(a, side);
  const stacked = useMemo(
    () =>
      totals
        .filter((c) => c.total > 0)
        .slice(0, STACKED)
        .map((c) => c.category),
    [totals],
  );
  const data = useMemo(() => {
    const sideIds = new Set(totals.map((c) => c.category));
    return a.byMonth.map((m) => {
      const row: Record<string, number | string> = { month: f.month(m.month) };
      let rest = 0;
      for (const [k, v] of Object.entries(m.byCategory) as [CategoryId, number][]) {
        if (stacked.includes(k)) row[k] = scale(v, m.income);
        else if (sideIds.has(k)) rest += v;
      }
      row.rest = scale(rest, m.income);
      return row;
    });
  }, [a.byMonth, totals, stacked, scale, f]);
  const fmt = (v: number) => (mode === 'pct' ? `${v.toFixed(1)}%` : f.eur(v));
  return (
    <div className="h-72 text-slate-500">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
          <CartesianGrid {...GRID} />
          <XAxis dataKey="month" tick={AXIS_TICK} tickLine={false} axisLine={false} />
          <YAxis
            tick={AXIS_TICK}
            tickFormatter={(v: number) => (mode === 'pct' ? `${v}%` : f.eurCompact(v))}
            tickLine={false}
            axisLine={false}
            width={60}
          />
          <Tooltip formatter={(v, n) => [fmt(Number(v)), n === 'rest' ? t('overview.others') : cats.get(n as CategoryId).label]} />
          {stacked.map((c) => (
            <Area
              key={c}
              dataKey={c as string}
              stackId="1"
              type="monotone"
              stroke={cats.get(c).color}
              fill={cats.get(c).color}
              fillOpacity={0.55}
            />
          ))}
          <Area dataKey="rest" stackId="1" type="monotone" stroke="#9ca3af" fill="#9ca3af" fillOpacity={0.4} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
});

interface TableProps {
  totals: CategoryTotal[];
  analysis: Analysis;
  side: CatSide;
  selected?: CategoryId;
  onSelect: (c: CategoryId) => void;
  onEdit: (c: CategoryId) => void;
}

function CategoryTable({ totals, analysis: a, side, selected, onSelect, onEdit }: TableProps) {
  const { t } = useI18n();
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead>
          <tr className="text-left text-xs text-slate-500 uppercase">
            <th className="py-2 font-medium">{t('cat.col.category')}</th>
            <th className="py-2 text-right font-medium">{t('cat.col.total')}</th>
            <th className="py-2 text-right font-medium">{t('cat.col.share')}</th>
            <th className="py-2 text-right font-medium">{t('cat.col.ops')}</th>
            <th className="w-40 py-2 pl-4 font-medium">{t('cat.col.trend')}</th>
            {a.byYear.map((y) => (
              <th key={y.year} className="py-2 text-right font-medium">
                {t('cat.col.perMonth', { y: y.year })}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {totals.map((c) => (
            <CategoryRow
              key={c.category}
              total={c}
              analysis={a}
              side={side}
              selected={selected === c.category}
              onSelect={onSelect}
              onEdit={onEdit}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface RowProps {
  total: CategoryTotal;
  analysis: Analysis;
  side: CatSide;
  selected: boolean;
  onSelect: (c: CategoryId) => void;
  onEdit: (c: CategoryId) => void;
}

const CategoryRow = memo(function CategoryRow({ total: c, analysis: a, side, selected, onSelect, onEdit }: RowProps) {
  countRender('CategoryRow');
  const { t } = useI18n();
  const f = useFormat();
  const meta = useCategories().get(c.category);
  const trend = useMemo(() => a.byMonth.map((m) => m.byCategory[c.category] ?? 0), [a.byMonth, c.category]);
  return (
    <tr
      onClick={() => onSelect(c.category)}
      className={`cursor-pointer border-t border-slate-200/50 transition hover:bg-white/40 dark:border-white/5 dark:hover:bg-white/5 ${selected ? 'bg-white/50 dark:bg-white/10' : ''}`}
    >
      <td className="py-2">
        <span className="flex items-center gap-2">
          <CategoryIcon category={c.category} />
          {meta.label}
          {meta.custom && <IconButton icon={Pencil} label={t('action.edit')} onClick={() => onEdit(c.category)} />}
        </span>
      </td>
      <td className="py-2 text-right tabular-nums">{f.eur(c.total)}</td>
      <td className="py-2 text-right tabular-nums">{f.pct(c.shareOfIncome)}</td>
      <td className="py-2 text-right text-slate-500 tabular-nums">{c.count}</td>
      <td className="py-2 pl-4">
        <Sparkline values={trend} color={meta.color} />
      </td>
      {a.byYear.map((y, i) => (
        <YearCell key={y.year} year={y} prev={a.byYear[i - 1]} category={c.category} side={side} />
      ))}
    </tr>
  );
});

function YearCell({ year, prev, category, side }: { year: YearTotal; prev?: YearTotal; category: CategoryId; side: CatSide }) {
  const f = useFormat();
  const avg = (year.byCategory[category] ?? 0) / year.months;
  const prevAvg = prev ? (prev.byCategory[category] ?? 0) / prev.months : 0;
  const delta = prevAvg ? (avg - prevAvg) / Math.abs(prevAvg) : undefined;
  const good = delta !== undefined && (side === 'income' ? delta > 0 : delta < 0);
  return (
    <td className="py-2 text-right tabular-nums">
      {f.eur(avg)}
      {delta !== undefined && Number.isFinite(delta) && (
        <span className={`ml-1 text-xs ${good ? 'text-emerald-500' : 'text-rose-500'}`}>
          {delta > 0 ? '▲' : '▼'}
          {Math.abs(delta * 100).toFixed(0)}%
        </span>
      )}
    </td>
  );
}

interface DetailProps extends ChartProps {
  category: CategoryId;
  total: CategoryTotal;
  actions: MerchantActions;
  categoryOverrides: Record<string, CategoryId>;
}

function CategoryDetail({ category, total, analysis: a, side, mode, scale, actions, categoryOverrides }: DetailProps) {
  const { t } = useI18n();
  const f = useFormat();
  const meta = useCategories().get(category);
  const data = a.byMonth.map((m) => ({ month: f.month(m.month), value: scale(m.byCategory[category] ?? 0, m.income) }));
  const merchants = (side === 'income' ? a.incomeByMerchant : a.byMerchant).filter((m) => m.category === category);
  const subs = total.subLabels.filter((s) => s.label !== null || total.subLabels.length > 1);
  return (
    <div className="grid gap-4 lg:grid-cols-5 3xl:grid-cols-1">
      <div className="grid gap-4 lg:col-span-3 3xl:col-span-1">
        <Card title={t('cat.monthly', { c: meta.label })}>
          <div className="h-60 text-slate-500">
            <ResponsiveContainer>
              <AreaChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
                <defs>
                  <linearGradient id="catFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={meta.color} stopOpacity={0.5} />
                    <stop offset="1" stopColor={meta.color} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid {...GRID} />
                <XAxis dataKey="month" tick={AXIS_TICK} tickLine={false} axisLine={false} />
                <YAxis
                  tick={AXIS_TICK}
                  tickFormatter={(v: number) => (mode === 'pct' ? `${v}%` : f.eurCompact(v))}
                  tickLine={false}
                  axisLine={false}
                  width={60}
                />
                <Tooltip formatter={(v) => (mode === 'pct' ? `${Number(v).toFixed(1)}%` : f.eur(Number(v)))} />
                <Area dataKey="value" name={meta.label} type="monotone" stroke={meta.color} strokeWidth={2} fill="url(#catFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
        {subs.length > 0 && (
          <Card title={t('cat.subLabels')}>
            <ul className="grid gap-2 text-sm">
              {subs.map((s) => (
                <li key={s.label ?? '∅'} className="grid grid-cols-[1fr_auto_auto] items-center gap-x-3 gap-y-1">
                  <span className={s.label ? '' : 'text-slate-500 italic'}>{s.label ?? t('cat.noSubLabel')}</span>
                  <span className="tabular-nums">{f.eur(s.total)}</span>
                  <span className="w-12 text-right text-xs text-slate-500">{s.count}×</span>
                  <div className="col-span-3">
                    <ProgressBar value={total.total ? s.total / total.total : 0} color={meta.color} />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
      <Card title={t('cat.brands')} className="lg:col-span-2 3xl:col-span-1">
        <ul className="grid gap-3">
          {merchants.map((m) => (
            <li key={m.merchantKey}>
              <BrandRow m={m} actions={actions} overridden={m.merchantKey in categoryOverrides} />
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

const BrandRow = memo(function BrandRow({ m, actions, overridden }: { m: MerchantTotal; actions: MerchantActions; overridden: boolean }) {
  countRender('BrandRow');
  const { t } = useI18n();
  const f = useFormat();
  return (
    <MerchantLine
      name={merchantName(m, t)}
      category={m.category}
      domain={m.domain}
      logo={m.logo}
      size={28}
      onLogoClick={() => actions.onEditLogo(m)}
      subtitle={<CategorySelect value={m.category} overridden={overridden} onChange={(c) => actions.onCategory(m.merchantKey, c)} />}
      right={
        <div className="text-right">
          <div className="text-sm tabular-nums">{f.eur(m.total)}</div>
          <div className="text-xs text-slate-500">{m.count}×</div>
        </div>
      }
    />
  );
});
