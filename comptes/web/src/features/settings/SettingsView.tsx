import type { CategoryId, LogoProvider, SubLabelRule } from '@toolbox/comptes-core';
import { LOOKUP_PROVIDERS, type LogoSearchConfig, type MerchantLookup } from '@toolbox/merchant-lookup';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { ThemeSwitcher } from '@toolbox/theme/react';
import { useState } from 'react';
import { CategoryIcon } from '../../entities/category/CategoryIcon';
import { CategorySelect } from '../../entities/category/CategorySelect';
import { Card } from '../../shared/ui/Card';
import { ConfirmButton } from '../../shared/ui/ConfirmButton';
import { IconButton } from '../../shared/ui/IconButton';
import { Segmented } from '../../shared/ui/Segmented';
import { useI18n } from '../../shared/i18n';
import { useCategories } from '../../entities/category/categories';
import type { LookupProgress } from '../../entities/merchant/useLookupQueue';

export function InternalNamesCard({
  names,
  internalCount,
  onSave,
}: {
  names: string[];
  internalCount: number;
  onSave: (n: string[]) => void;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(names.join('\n'));
  return (
    <Card title={t('settings.internal')}>
      <p className="mb-2 text-sm text-slate-600 dark:text-slate-300">{t('settings.internalBody')}</p>
      <textarea className="field h-24 w-full font-mono" value={draft} onChange={(e) => setDraft(e.target.value)} />
      <div className="mt-2 flex items-center gap-2">
        <button
          className="btn-primary"
          onClick={() =>
            onSave(
              draft
                .split('\n')
                .map((s) => s.trim())
                .filter(Boolean),
            )
          }
        >
          {t('action.save')}
        </button>
        <span className="text-xs text-slate-500">{t('settings.internalCount', { n: internalCount })}</span>
      </div>
    </Card>
  );
}

export function LogosCard({ provider, onProvider }: { provider: LogoProvider; onProvider: (p: LogoProvider) => void }) {
  const { t } = useI18n();
  return (
    <Card title={t('settings.logos')}>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{t('settings.logosBody')}</p>
      <Segmented<LogoProvider>
        value={provider}
        onChange={onProvider}
        options={[
          { value: 'google', label: 'Google' },
          { value: 'duckduckgo', label: 'DuckDuckGo' },
          { value: 'off', label: t('settings.logo.off') },
        ]}
      />
    </Card>
  );
}

interface LookupProps {
  enabled: boolean;
  providers: Record<string, boolean>;
  lookups: Record<string, MerchantLookup>;
  progress: LookupProgress;
  secrets: LogoSearchConfig;
  onEnabled: (v: boolean) => void;
  onProvider: (id: string, v: boolean) => void;
  onRetry: () => void;
  onClear: () => void;
  onSecrets: (patch: LogoSearchConfig) => void;
}

export function LookupCard(p: LookupProps) {
  const { t } = useI18n();
  const all = Object.values(p.lookups);
  const count = (s: MerchantLookup['status']) => all.filter((l) => l.status === s).length;
  const secretFields: [keyof LogoSearchConfig & string, Parameters<typeof t>[0]][] = [
    ['brandfetchClientId', 'settings.keys.brandfetch'],
    ['googleApiKey', 'settings.keys.googleKey'],
    ['googleCx', 'settings.keys.googleCx'],
  ];
  return (
    <Card title={t('settings.lookup')} className="lg:col-span-2">
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{t('settings.lookupBody')}</p>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <Toggle checked={p.enabled} onChange={p.onEnabled} label={t('settings.lookupEnabled')} />
        {LOOKUP_PROVIDERS.map((prov) => (
          <Toggle key={prov.id} checked={p.providers[prov.id] !== false} onChange={(v) => p.onProvider(prov.id, v)} label={prov.label} />
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        {p.progress.running
          ? t('settings.lookupRunning', { done: p.progress.done, total: p.progress.total })
          : t('settings.lookupStatus', {
              found: count('found'),
              missing: count('not-found'),
              errors: count('error'),
              pending: p.progress.pending,
            })}
      </p>
      <div className="mt-2 flex gap-2">
        <button className="btn" onClick={p.onRetry}>
          {t('settings.lookupRetry')}
        </button>
        <button className="btn" onClick={p.onClear}>
          {t('settings.lookupClear')}
        </button>
      </div>
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-slate-600 dark:text-slate-300">{t('settings.keys')}</summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {secretFields.map(([key, label]) => (
            <label key={key} className="grid gap-1 text-xs">
              {t(label)}
              <input
                className="field"
                type="password"
                autoComplete="off"
                value={p.secrets[key] ?? ''}
                onChange={(e) => p.onSecrets({ [key]: e.target.value })}
              />
            </label>
          ))}
        </div>
      </details>
    </Card>
  );
}

export function AppearanceCard() {
  const { t } = useI18n();
  return (
    <Card title={t('settings.appearance')}>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{t('settings.appearanceBody')}</p>
      <ThemeSwitcher labels={{ system: t('theme.system'), light: t('theme.light'), dark: t('theme.dark') }} />
    </Card>
  );
}

export function SalaryMonthCard({ day, onDay }: { day: number; onDay: (d: number) => void }) {
  const { t } = useI18n();
  return (
    <Card title={t('settings.salary')}>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{t('settings.salaryBody')}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Toggle checked={day > 0} onChange={(on) => onDay(on ? 20 : 0)} label={t('settings.salaryToggle')} />
        {day > 0 && (
          <label className="inline-flex items-center gap-2 text-sm">
            {t('settings.salaryFromDay')}
            <input
              type="number"
              min={1}
              max={31}
              className="field w-16 py-0.5"
              value={day}
              onChange={(e) => onDay(Math.min(31, Math.max(1, Number(e.target.value) || 1)))}
            />
          </label>
        )}
      </div>
    </Card>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2">
      <input type="checkbox" className="h-4 w-4 accent-violet-500" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

interface CustomCatsProps {
  ids: CategoryId[];
  onNew: () => void;
  onEdit: (id: CategoryId) => void;
  onDelete: (id: CategoryId) => void;
}

export function CustomCategoriesCard({ ids, onNew, onEdit, onDelete }: CustomCatsProps) {
  const { t } = useI18n();
  const cats = useCategories();
  return (
    <Card
      title={t('cat.custom')}
      actions={
        <button className="btn" onClick={onNew}>
          <Plus className="h-4 w-4" /> {t('cat.new')}
        </button>
      }
    >
      <ul className="grid gap-2 text-sm">
        {ids.map((id) => (
          <li key={id} className="flex items-center gap-2">
            <CategoryIcon category={id} />
            <span className="flex-1">{cats.get(id).label}</span>
            <IconButton icon={Pencil} label={t('action.edit')} onClick={() => onEdit(id)} />
            <IconButton icon={Trash2} label={t('action.delete')} onClick={() => onDelete(id)} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

interface RulesProps {
  rules: SubLabelRule[];
  onUpsert: (r: SubLabelRule) => void;
  onDelete: (id: string) => void;
}

export function SubLabelRulesCard({ rules, onUpsert, onDelete }: RulesProps) {
  const { t } = useI18n();
  const add = () => onUpsert({ id: `rule-${Date.now().toString(36)}`, category: 'taxes', label: '', pattern: '' });
  return (
    <Card
      title={t('settings.subLabels')}
      className="lg:col-span-2"
      actions={
        <button className="btn" onClick={add}>
          <Plus className="h-4 w-4" /> {t('action.add')}
        </button>
      }
    >
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{t('settings.subLabelsBody')}</p>
      <ul className="grid gap-2">
        {rules.map((r) => (
          <li key={r.id} className="grid grid-cols-[auto_1fr_2fr_auto] items-center gap-2">
            <CategorySelect value={r.category} onChange={(c) => c && onUpsert({ ...r, category: c })} />
            <input
              className="field"
              value={r.label}
              placeholder={t('ops.col.subLabel')}
              onChange={(e) => onUpsert({ ...r, label: e.target.value })}
            />
            <input
              className="field font-mono text-xs"
              value={r.pattern}
              placeholder={t('settings.subLabel.pattern')}
              onChange={(e) => onUpsert({ ...r, pattern: e.target.value })}
            />
            <IconButton icon={Trash2} label={t('action.delete')} onClick={() => onDelete(r.id)} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function OverridesCard({ count, onClear }: { count: number; onClear: () => void }) {
  const { t } = useI18n();
  return (
    <Card title={t('settings.overrides')}>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{t('settings.overridesBody', { n: count })}</p>
      <ConfirmButton
        label={t('settings.overridesClear')}
        question="?"
        confirmLabel={t('action.delete')}
        cancelLabel={t('action.cancel')}
        onConfirm={onClear}
      />
    </Card>
  );
}

export function DataCard({ onReset }: { onReset: () => void }) {
  const { t } = useI18n();
  return (
    <Card title={t('settings.data')}>
      <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{t('settings.dataBody')}</p>
      <ConfirmButton
        label={t('settings.reset')}
        question={t('settings.resetConfirm')}
        confirmLabel={t('action.delete')}
        cancelLabel={t('action.cancel')}
        onConfirm={onReset}
      />
    </Card>
  );
}
