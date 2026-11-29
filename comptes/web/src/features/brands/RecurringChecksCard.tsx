import type { CategoryId, MerchantTotal } from '@toolbox/comptes-core';
import { CategorySelect } from '../../entities/category/CategorySelect';
import { InlineEdit } from '../../shared/ui/InlineEdit';
import { Card } from '../../shared/ui/Card';
import { useI18n } from '../../shared/i18n';
import { useFormat } from '../../shared/lib/format';
import { merchantName } from '../../entities/merchant/merchant';
import type { MerchantActions } from '../../entities/merchant/types';

/** Checks grouped by identical amount, to name what each recurring check pays for. */
interface Props {
  checks: MerchantTotal[];
  actions: MerchantActions;
  categoryOverrides: Record<string, CategoryId>;
}

export function RecurringChecksCard({ checks, actions, categoryOverrides }: Props) {
  const { t, locale } = useI18n();
  const f = useFormat();
  if (!checks.length) return null;
  return (
    <Card title={t('checks.title')}>
      <p className="mb-3 text-xs text-slate-500">{t('checks.hint')}</p>
      <ul className="grid gap-2 text-sm">
        {checks.map((m) => (
          <li key={m.merchantKey} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[1fr_auto_auto_auto]">
            <InlineEdit
              value={merchantName(m, t, locale)}
              label={t('action.rename')}
              onSave={(v) => actions.onRename(m.merchantKey, v || null)}
            />
            <CategorySelect
              value={m.category}
              overridden={m.merchantKey in categoryOverrides}
              onChange={(c) => actions.onCategory(m.merchantKey, c)}
            />
            <span className="text-xs text-slate-500">
              {m.count}× · {f.date(m.first)} → {f.date(m.last)}
            </span>
            <span className="text-right tabular-nums">{f.eur(m.total)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
