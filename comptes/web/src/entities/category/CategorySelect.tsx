import type { CategoryId } from '@toolbox/comptes-core';
import { memo, useState } from 'react';
import { useI18n } from '../../shared/i18n';
import { useCategories } from './categories';
import { countRender } from '../../shared/lib/renderCount';

const RESET = '__reset';

interface Props {
  value: CategoryId;
  onChange: (c: CategoryId | null) => void;
  /** Shows "reset to automatic" when the value is a manual override. */
  overridden?: boolean;
  compact?: boolean;
}

/** Native select that renders its ~30 options only once focused: tables show hundreds of them. */
export const CategorySelect = memo(function CategorySelect({ value, onChange, overridden, compact = true }: Props) {
  countRender('CategorySelect');
  const { t } = useI18n();
  const { list, get } = useCategories();
  const [open, setOpen] = useState(false);
  const label = (id: CategoryId) => (get(id).custom ? `★ ${get(id).label}` : get(id).label);
  return (
    <select
      className={`field ${compact ? 'max-w-[12rem] py-0.5 text-xs' : ''}`}
      value={value}
      aria-label={t('ops.col.category')}
      onPointerDown={() => setOpen(true)}
      onFocus={() => setOpen(true)}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => onChange(e.target.value === RESET ? null : (e.target.value as CategoryId))}
    >
      {open ? (
        list.map((c) => (
          <option key={c.id} value={c.id}>
            {label(c.id)}
          </option>
        ))
      ) : (
        <option value={value}>{label(value)}</option>
      )}
      {open && overridden && <option value={RESET}>{t('category.reset')}</option>}
    </select>
  );
});

/** Category filter with an "all" entry. */
export function CategoryFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useI18n();
  const { list } = useCategories();
  return (
    <select className="field" value={value} onChange={(e) => onChange(e.target.value)} aria-label={t('ops.col.category')}>
      <option value="">{t('brands.allCategories')}</option>
      {list.map((c) => (
        <option key={c.id} value={c.id}>
          {c.label}
        </option>
      ))}
    </select>
  );
}
