import type { CategoryId, EnrichedOperation, Extract } from '@comptes/core';
import { Eye, EyeOff } from 'lucide-react';
import { memo, useDeferredValue, useMemo, useState } from 'react';
import { CategoryFilter, CategorySelect } from '../components/CategorySelect';
import { MerchantLogo } from '../components/MerchantLogo';
import { Card } from '../components/ui/Card';
import { IconButton } from '../components/ui/IconButton';
import { SearchInput } from '../components/ui/SearchInput';
import { Segmented } from '../components/ui/Segmented';
import { useI18n } from '../i18n';
import { useFormat } from '../lib/format';
import { merchantName } from '../lib/merchant';
import { countRender } from '../lib/renderCount';

export type Visibility = 'all' | 'visible' | 'hidden';

const VISIBILITY: Record<Visibility, (o: EnrichedOperation) => boolean> = {
  all: () => true,
  visible: (o) => o.visible,
  hidden: (o) => !o.visible,
};
const PAGE = 200;

/** Lowercase without any whitespace, so "175,00 €" matches the locale's narrow no-break spaces. */
const searchable = (s: string) => s.toLowerCase().replace(/\s+/g, '');

export interface OperationFilters {
  query: string;
  category: string;
  extract: string;
  visibility: Visibility;
}

interface Props {
  ops: EnrichedOperation[];
  extracts: Extract[];
  filters: OperationFilters;
  subLabelSuggestions: string[];
  /** Manual per-operation categories. */
  categoryOverrides: Record<string, CategoryId>;
  merchantCategoryOverrides: Record<string, CategoryId>;
  onFilters: (patch: Partial<OperationFilters>) => void;
  onHidden: (ids: string[], hidden: boolean) => void;
  onCategory: (op: EnrichedOperation, c: CategoryId | null) => void;
  onSubLabel: (opId: string, label: string | null) => void;
}

export function OperationsView(p: Props) {
  const { t } = useI18n();
  const f = useFormat();
  const [limit, setLimit] = useState(PAGE);
  countRender('OperationsView');
  // Typing stays responsive: the long list re-filters at lower priority.
  const { query, category, extract, visibility } = useDeferredValue(p.filters);
  const list = useMemo(() => {
    const needle = searchable(query);
    return p.ops.filter(
      (o) =>
        (!category || o.category === category) &&
        (!extract || o.sources.includes(extract)) &&
        VISIBILITY[visibility](o) &&
        (!needle ||
          searchable(`${o.merchant} ${o.name} ${o.memo} ${o.subLabel ?? ''} ${o.amount} ${f.eur(o.amount, true)}`).includes(needle)),
    );
  }, [p.ops, query, category, extract, visibility, f]);
  const total = list.filter((o) => o.visible).reduce((s, o) => s + o.amount, 0);
  const ids = list.map((o) => o.id);

  return (
    <Card
      title={t('ops.count', { n: list.length, total: f.eur(total, true) })}
      actions={
        <>
          <SearchInput value={p.filters.query} onChange={(v) => p.onFilters({ query: v })} placeholder={t('ops.searchPh')} />
          <CategoryFilter value={p.filters.category} onChange={(v) => p.onFilters({ category: v })} />
          <select
            className="field max-w-48"
            value={p.filters.extract}
            onChange={(e) => p.onFilters({ extract: e.target.value })}
            aria-label={t('tab.extracts')}
          >
            <option value="">{t('ops.allExtracts')}</option>
            {p.extracts.map((e) => (
              <option key={e.id} value={e.id}>
                {e.fileName}
              </option>
            ))}
          </select>
          <Segmented<Visibility>
            value={p.filters.visibility}
            onChange={(v) => p.onFilters({ visibility: v })}
            options={(['all', 'visible', 'hidden'] as const).map((v) => ({ value: v, label: t(`ops.vis.${v}`) }))}
          />
          <button className="btn" onClick={() => p.onHidden(ids, true)} title={t('ops.hideListHint')}>
            <EyeOff className="h-4 w-4" /> {t('ops.hideList')}
          </button>
          <button className="btn" onClick={() => p.onHidden(ids, false)} title={t('ops.showListHint')}>
            <Eye className="h-4 w-4" /> {t('ops.showList')}
          </button>
        </>
      }
    >
      <datalist id="sublabels">
        {p.subLabelSuggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500 uppercase">
              <th className="w-10 py-2" />
              <th className="py-2 font-medium">{t('ops.col.date')}</th>
              <th className="py-2 font-medium">{t('ops.col.merchant')}</th>
              <th className="py-2 font-medium">{t('ops.col.category')}</th>
              <th className="py-2 font-medium">{t('ops.col.subLabel')}</th>
              <th className="py-2 text-right font-medium">{t('ops.col.amount')}</th>
            </tr>
          </thead>
          <tbody>
            {list.slice(0, limit).map((o) => (
              <OperationRow
                key={o.id}
                op={o}
                categoryOverridden={o.id in p.categoryOverrides || o.merchantKey in p.merchantCategoryOverrides}
                onHidden={p.onHidden}
                onCategory={p.onCategory}
                onSubLabel={p.onSubLabel}
              />
            ))}
          </tbody>
        </table>
      </div>
      {list.length > limit && (
        <div className="mt-3 flex justify-center">
          <button className="btn" onClick={() => setLimit((l) => l + PAGE)}>
            {t('action.showMore', { n: list.length - limit })}
          </button>
        </div>
      )}
    </Card>
  );
}

interface RowProps {
  op: EnrichedOperation;
  categoryOverridden: boolean;
  onHidden: Props['onHidden'];
  onCategory: Props['onCategory'];
  onSubLabel: Props['onSubLabel'];
}

const OperationRow = memo(function OperationRow({ op: o, categoryOverridden, onHidden, onCategory, onSubLabel }: RowProps) {
  countRender('OperationRow');
  const { t } = useI18n();
  const f = useFormat();
  return (
    <tr className={`border-t border-slate-200/50 dark:border-white/5 ${o.visible ? '' : 'opacity-40'}`}>
      <td className="py-1.5">
        <IconButton
          icon={o.hidden ? EyeOff : Eye}
          label={t(o.hidden ? 'ops.show' : 'ops.hide')}
          onClick={() => onHidden([o.id], !o.hidden)}
        />
      </td>
      <td className="py-1.5 whitespace-nowrap text-slate-500 tabular-nums">{f.date(o.date)}</td>
      <td className="py-1.5">
        <div className="flex items-center gap-2">
          <MerchantLogo category={o.category} domain={o.domain} logo={o.logo} size={28} />
          <div className="min-w-0">
            <div className="truncate font-medium">{merchantName(o, t)}</div>
            <div className="max-w-md truncate text-xs text-slate-500" title={o.memo}>
              {o.name}
            </div>
          </div>
        </div>
      </td>
      <td className="py-1.5">
        <CategorySelect value={o.category} overridden={categoryOverridden} onChange={(c) => onCategory(o, c)} />
      </td>
      <td className="py-1.5">
        <input
          key={o.subLabel ?? ''}
          className="field w-36 py-0.5 text-xs"
          list="sublabels"
          defaultValue={o.subLabel ?? ''}
          placeholder={t('ops.subLabelPh')}
          aria-label={t('ops.col.subLabel')}
          onBlur={(e) => e.target.value !== (o.subLabel ?? '') && onSubLabel(o.id, e.target.value.trim() || null)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </td>
      <td
        className={`py-1.5 text-right font-medium whitespace-nowrap tabular-nums ${o.amount > 0 ? 'text-emerald-600 dark:text-emerald-400' : ''}`}
      >
        {f.eur(o.amount, true)}
      </td>
    </tr>
  );
});
