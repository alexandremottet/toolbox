import type { MerchantTotal } from '@toolbox/comptes-core';
import { Globe } from 'lucide-react';
import type { CategoryId } from '@toolbox/comptes-core';
import { memo, useDeferredValue, useMemo, useState } from 'react';
import { CategoryFilter, CategorySelect } from '../../entities/category/CategorySelect';
import { InlineEdit } from '../../shared/ui/InlineEdit';
import { MerchantLogo } from '../../entities/merchant/MerchantLogo';
import { Card } from '../../shared/ui/Card';
import { SearchInput } from '../../shared/ui/SearchInput';
import { Segmented } from '../../shared/ui/Segmented';
import { Sparkline } from '../../shared/ui/Sparkline';
import { useI18n } from '../../shared/i18n';
import { useCategories } from '../../entities/category/categories';
import { useFormat } from '../../shared/lib/format';
import { merchantName } from '../../entities/merchant/merchant';
import { countRender } from '../../shared/lib/renderCount';
import type { MerchantActions } from '../../entities/merchant/types';

export type BrandSort = 'total' | 'count' | 'recent';

const SORTERS: Record<BrandSort, (a: MerchantTotal, b: MerchantTotal) => number> = {
  total: (a, b) => b.total - a.total,
  count: (a, b) => b.count - a.count,
  recent: (a, b) => b.last.localeCompare(a.last),
};
const PAGE = 60;

interface Props {
  merchants: MerchantTotal[];
  months: string[];
  query: string;
  category: string;
  sort: BrandSort;
  actions: MerchantActions;
  categoryOverrides: Record<string, CategoryId>;
  onQuery: (q: string) => void;
  onCategory: (c: string) => void;
  onSort: (s: BrandSort) => void;
}

export function BrandsView({ merchants, months, query, category, sort, actions, categoryOverrides, onQuery, onCategory, onSort }: Props) {
  countRender('BrandsView');
  const { t } = useI18n();
  const [limit, setLimit] = useState(PAGE);
  const deferredQuery = useDeferredValue(query);
  const list = useMemo(() => {
    const needle = deferredQuery.toLowerCase();
    return merchants
      .filter((m) => (!category || m.category === category) && (!needle || merchantName(m, t).toLowerCase().includes(needle)))
      .sort(SORTERS[sort]);
  }, [merchants, deferredQuery, category, sort, t]);
  return (
    <div className="grid gap-4">
      <Card
        title={t('brands.count', { n: list.length })}
        actions={
          <>
            <SearchInput value={query} onChange={onQuery} placeholder={t('action.search')} />
            <CategoryFilter value={category} onChange={onCategory} />
            <Segmented<BrandSort>
              value={sort}
              onChange={onSort}
              options={[
                { value: 'total', label: t('brands.sort.total') },
                { value: 'count', label: t('brands.sort.count') },
                { value: 'recent', label: t('brands.sort.recent') },
              ]}
            />
          </>
        }
      >
        <p className="text-xs text-slate-500">{t('brands.hint')}</p>
      </Card>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 3xl:grid-cols-6">
        {list.slice(0, limit).map((m) => (
          <BrandCard key={m.merchantKey} merchant={m} months={months} actions={actions} overridden={m.merchantKey in categoryOverrides} />
        ))}
      </div>
      {list.length > limit && (
        <button className="btn mx-auto" onClick={() => setLimit((l) => l + PAGE)}>
          {t('action.showMore', { n: list.length - limit })}
        </button>
      )}
    </div>
  );
}

interface CardProps {
  merchant: MerchantTotal;
  months: string[];
  actions: MerchantActions;
  overridden: boolean;
}

const BrandCard = memo(function BrandCard({ merchant: m, months, actions, overridden }: CardProps) {
  countRender('BrandCard');
  const { t } = useI18n();
  const f = useFormat();
  const color = useCategories().get(m.category).color;
  const found = m.lookup?.status === 'found' ? m.lookup : undefined;
  const trend = useMemo(() => months.map((mo) => m.byMonth[mo] ?? 0), [months, m.byMonth]);
  return (
    <div className="glass flex flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <button
          className="cursor-pointer rounded-xl transition hover:ring-2 hover:ring-violet-400"
          onClick={() => actions.onEditLogo(m)}
          title={t('brands.logo')}
        >
          <MerchantLogo category={m.category} domain={m.domain} logo={m.logo} size={44} />
        </button>
        <div className="min-w-0 flex-1">
          <InlineEdit
            className="font-semibold"
            value={merchantName(m, t)}
            label={t('action.rename')}
            onSave={(v) => actions.onRename(m.merchantKey, v || null)}
          />
          <div className="mt-1">
            <CategorySelect value={m.category} overridden={overridden} onChange={(c) => actions.onCategory(m.merchantKey, c)} />
          </div>
        </div>
      </div>
      <div className="flex items-end justify-between gap-2">
        <div>
          <div className="text-xl font-semibold tabular-nums">{f.eur(m.total)}</div>
          <div className="text-xs text-slate-500">
            {t('brands.stats', { n: m.count, avg: f.eur(m.average, true), p: f.pct(m.shareOfIncome) })}
          </div>
        </div>
        <Sparkline values={trend} color={color} className="h-10 w-24" />
      </div>
      <div className="flex items-center gap-2 text-xs text-slate-400">
        {f.date(m.first)} → {f.date(m.last)}
        {found && (
          <span className="ml-auto inline-flex items-center gap-1" title={[found.naf, found.siren].filter(Boolean).join(' · ')}>
            <Globe className="h-3 w-3" /> {t('brands.identifiedOnline', { src: found.sources.join(', ') })}
          </span>
        )}
      </div>
    </div>
  );
});
