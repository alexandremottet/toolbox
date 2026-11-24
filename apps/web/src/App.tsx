import { analyze, enrich, type CategoryId, type CustomCategory, type MerchantTotal } from '@comptes/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CategoryForm } from './components/CategoryForm';
import { LogoProviderContext } from './components/logoContext';
import { LogoPicker } from './components/LogoPicker';
import { Toasts } from './components/ui/Toasts';
import { useI18n } from './i18n';
import { CategoriesProvider, useCategories } from './lib/categories';
import { merchantName } from './lib/merchant';
import { countRender } from './lib/renderCount';
import { useStableItems } from './lib/stable';
import * as A from './state/actions';
import { periodRange } from './state/period';
import { AlertTriangle } from 'lucide-react';
import { useFormat } from './lib/format';
import { useSecrets } from './state/secrets';
import { useStore } from './state/store';
import { useLookupQueue } from './state/useLookupQueue';
import { useStableAnalysis } from './state/useStableAnalysis';
import { BrandsView, type BrandSort } from './views/BrandsView';
import { CategoriesView, type CatMode } from './views/CategoriesView';
import { EmptyState } from './views/EmptyState';
import { ExtractsView } from './views/ExtractsView';
import { Header, type Tab, type Theme } from './views/Header';
import { ImportDialog } from './views/ImportDialog';
import { OperationsView, type Visibility } from './views/OperationsView';
import { OverviewView } from './views/OverviewView';
import { RecurringChecksCard } from './views/RecurringChecksCard';
import {
  CustomCategoriesCard,
  DataCard,
  InternalNamesCard,
  LogosCard,
  LookupCard,
  OverridesCard,
  SalaryMonthCard,
  SubLabelRulesCard,
} from './views/SettingsView';
import type { MerchantActions } from './views/types';

const THEME_KEY = 'comptes-theme';
const NEXT_THEME: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' };

function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      return (localStorage.getItem(THEME_KEY) as Theme) || 'system';
    } catch {
      return 'system';
    }
  });
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches);
      const root = document.documentElement;
      root.classList.toggle('dark', dark);
      root.style.cssText = dark ? 'background:#020617;color-scheme:dark' : 'background:#f1f5f9;color-scheme:light';
    };
    apply();
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {}
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
  return [theme, () => setTheme((t) => NEXT_THEME[t])];
}

export function App() {
  const { data } = useStore();
  return (
    <CategoriesProvider custom={data.customCategories}>
      <LogoProviderContext.Provider value={data.settings.logoProvider}>
        <Shell />
      </LogoProviderContext.Provider>
    </CategoriesProvider>
  );
}

/** Container: wires the store to props-driven views. */
function Shell() {
  countRender('Shell');
  const store = useStore();
  const { data, ui, setUi, apply, loaded } = store;
  const { t } = useI18n();
  const fmt = useFormat();
  const { registry } = useCategories();
  const [theme, nextTheme] = useTheme();
  const [secrets, setSecrets] = useSecrets();
  const [pendingSave, setPendingSave] = useState<File | null>(null);
  const [logoFor, setLogoFor] = useState<MerchantTotal | null>(null);
  const [categoryForm, setCategoryForm] = useState<{ initial?: CustomCategory } | null>(null);
  const ofxInput = useRef<HTMLInputElement>(null);
  const saveInput = useRef<HTMLInputElement>(null);

  const ops = useStableItems(
    useMemo(() => enrich(data), [data]),
    (o) => o.id,
  );
  const lastDate = useMemo(() => ops.reduce((m, o) => (o.date > m ? o.date : m), ''), [ops]);
  const years = useMemo(() => [...new Set(ops.map((o) => o.periodDate.slice(0, 4)))].sort().reverse(), [ops]);
  const months = useMemo(() => [...new Set(ops.map((o) => o.periodDate.slice(0, 7)))].sort().reverse(), [ops]);
  const filter = useMemo(
    () => ({ ...periodRange(ui.period, lastDate), accountIds: ui.account ? [ui.account] : [] }),
    [ui.period, ui.account, lastDate],
  );
  const analysis = useStableAnalysis(useMemo(() => analyze(ops, filter, registry), [ops, filter, registry]));
  const periodOps = useMemo(
    () =>
      ops.filter(
        (o) =>
          (!filter.from || o.periodDate >= filter.from) &&
          (!filter.to || o.periodDate <= filter.to) &&
          (!ui.account || o.accountId === ui.account),
      ),
    [ops, filter, ui.account],
  );
  const progress = useLookupQueue(data, ops, apply, loaded);
  const empty = data.operations.length === 0;

  const merchantActions = useMemo<MerchantActions>(
    () => ({
      onCategory: (key, c) => apply(A.setMerchantCategory(key, c)),
      onRename: (key, label) => apply(A.renameMerchant(key, label)),
      onEditLogo: setLogoFor,
    }),
    [apply],
  );
  const opHandlers = useMemo(
    () => ({
      onHidden: (ids: string[], hidden: boolean) => apply(A.setOpsHidden(ids, hidden)),
      onCategory: (op: { id: string; merchantKey: string }, c: CategoryId | null) => apply(A.setOpMerchantCategory(op, c)),
      onSubLabel: (id: string, label: string | null) => apply(A.setOpSubLabel(id, label)),
    }),
    [apply],
  );
  const viewHandlers = useMemo(
    () => ({
      onCatMode: (v: CatMode) => setUi({ catMode: v }),
      onCatSelect: (v: CategoryId) => setUi({ cat: v }),
      onNewCategory: () => setCategoryForm({}),
      onBrandQuery: (v: string) => setUi({ bQ: v }),
      onBrandCategory: (v: string) => setUi({ bCat: v }),
      onBrandSort: (v: BrandSort) => setUi({ bSort: v }),
    }),
    [setUi],
  );
  const customCategories = data.customCategories;
  const onEditCategory = useCallback(
    (id: CategoryId) => setCategoryForm({ initial: customCategories.find((c) => c.id === id) }),
    [customCategories],
  );
  const recurringChecks = useMemo(() => analysis.byMerchant.filter((m) => m.merchantKey.startsWith('CHK:')), [analysis.byMerchant]);

  const onDropFiles = useCallback(
    (files: File[]) => {
      const json = files.find((f) => f.name.endsWith('.json'));
      if (json) void store.loadSave(json, 'replace');
      const ofx = files.filter((f) => /\.(ofx|qfx)$/i.test(f.name));
      if (ofx.length) void store.importExtracts(ofx);
    },
    [store],
  );

  const exportNow = () =>
    store.exportSave({
      generatedAt: new Date().toISOString(),
      period: filter,
      income: analysis.income,
      expenses: analysis.expenses,
      savingsRate: analysis.savingsRate,
      expensesByCategory: analysis.expensesByCategory,
      byMonth: analysis.byMonth,
      byYear: analysis.byYear,
      byMerchant: analysis.byMerchant.map(({ byMonth: _m, logo: _l, lookup: _k, ...m }) => ({ ...m, merchant: merchantName(m, t) })),
    });

  const subLabelSuggestions = useMemo(
    () => [...new Set([...data.subLabelRules.map((r) => r.label), ...Object.values(data.overrides.opSubLabel)].filter(Boolean))].sort(),
    [data.subLabelRules, data.overrides.opSubLabel],
  );
  const overrideCount = Object.values(data.overrides).reduce((n, m) => n + Object.keys(m).length, 0) + Object.keys(data.logos).length;

  const tab = ui.tab as Tab;
  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <Backdrop />
      <Header
        hasData={!empty}
        tab={tab}
        period={ui.period}
        years={years}
        months={months}
        account={ui.account}
        accounts={Object.values(data.accounts)}
        theme={theme}
        onTab={(v) => setUi({ tab: v })}
        onPeriod={(v) => setUi({ period: v })}
        onAccount={(v) => setUi({ account: v })}
        onAddExtract={() => ofxInput.current?.click()}
        onImport={() => saveInput.current?.click()}
        onExport={exportNow}
        onTheme={nextTheme}
      />
      <input
        ref={ofxInput}
        type="file"
        accept=".ofx,.qfx,application/x-ofx"
        multiple
        hidden
        onChange={(e) => {
          void store.importExtracts([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
      <input
        ref={saveInput}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) empty ? void store.loadSave(f, 'replace') : setPendingSave(f);
          e.target.value = '';
        }}
      />

      <main className={`mx-auto max-w-7xl px-4 py-6 ${tab === 'categories' || tab === 'brands' ? '3xl:max-w-none' : ''}`}>
        {!loaded ? null : empty ? (
          <EmptyState
            onAddExtract={() => ofxInput.current?.click()}
            onImport={() => saveInput.current?.click()}
            onDropFiles={onDropFiles}
          />
        ) : (
          <>
            {tab !== 'settings' && tab !== 'extracts' && filter.to && lastDate && filter.to > lastDate && (
              <p
                role="note"
                className="mb-4 flex items-start gap-2 rounded-xl border border-amber-300/70 bg-amber-50/80 px-3 py-2 text-sm text-amber-800 backdrop-blur dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-200"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                {t('period.partial', { date: fmt.date(lastDate) })}
              </p>
            )}
            {tab === 'overview' && <OverviewView analysis={analysis} onEditLogo={setLogoFor} />}
            {tab === 'categories' && (
              <CategoriesView
                analysis={analysis}
                mode={ui.catMode as CatMode}
                selected={(ui.cat || undefined) as CategoryId | undefined}
                actions={merchantActions}
                categoryOverrides={data.overrides.merchantCategory}
                onMode={viewHandlers.onCatMode}
                onSelect={viewHandlers.onCatSelect}
                onNewCategory={viewHandlers.onNewCategory}
                onEditCategory={onEditCategory}
              />
            )}
            {tab === 'brands' && (
              <div className="grid gap-4">
                <RecurringChecksCard
                  checks={recurringChecks}
                  actions={merchantActions}
                  categoryOverrides={data.overrides.merchantCategory}
                />
                <BrandsView
                  merchants={analysis.byMerchant}
                  months={analysis.months}
                  query={ui.bQ}
                  category={ui.bCat}
                  sort={ui.bSort as BrandSort}
                  actions={merchantActions}
                  categoryOverrides={data.overrides.merchantCategory}
                  onQuery={viewHandlers.onBrandQuery}
                  onCategory={viewHandlers.onBrandCategory}
                  onSort={viewHandlers.onBrandSort}
                />
              </div>
            )}
            {tab === 'operations' && (
              <OperationsView
                ops={periodOps}
                extracts={data.extracts}
                filters={{ query: ui.oQ, category: ui.oCat, extract: ui.oExt, visibility: ui.oVis as Visibility }}
                subLabelSuggestions={subLabelSuggestions}
                categoryOverrides={data.overrides.opCategory}
                merchantCategoryOverrides={data.overrides.merchantCategory}
                onFilters={(p) =>
                  setUi({
                    ...(p.query !== undefined && { oQ: p.query }),
                    ...(p.category !== undefined && { oCat: p.category }),
                    ...(p.extract !== undefined && { oExt: p.extract }),
                    ...(p.visibility !== undefined && { oVis: p.visibility }),
                  })
                }
                {...opHandlers}
              />
            )}
            {tab === 'extracts' && (
              <ExtractsView
                accounts={Object.values(data.accounts)}
                extracts={data.extracts}
                opCountByAccount={data.operations.reduce<Record<string, number>>(
                  (m, o) => ((m[o.accountId] = (m[o.accountId] ?? 0) + 1), m),
                  {},
                )}
                onRenameAccount={(id, label) => apply(A.renameAccount(id, label))}
                onExtractHidden={(id, h) => apply(A.setExtractHidden(id, h))}
                onDeleteExtract={store.deleteExtract}
              />
            )}
            {tab === 'settings' && (
              <div className="grid gap-4 lg:grid-cols-2">
                <InternalNamesCard
                  names={data.settings.selfNames}
                  internalCount={ops.filter((o) => o.category === 'internal').length}
                  onSave={(n) => apply(A.patchSettings({ selfNames: n }))}
                />
                <SalaryMonthCard
                  day={data.settings.salaryNextMonthFromDay}
                  onDay={(d) => apply(A.patchSettings({ salaryNextMonthFromDay: d }))}
                />
                <LogosCard provider={data.settings.logoProvider} onProvider={(p) => apply(A.patchSettings({ logoProvider: p }))} />
                <LookupCard
                  enabled={data.settings.onlineLookup}
                  providers={data.settings.lookupProviders}
                  lookups={data.lookups}
                  progress={progress}
                  secrets={secrets}
                  onEnabled={(v) => apply(A.patchSettings({ onlineLookup: v }))}
                  onProvider={(id, v) => apply(A.patchSettings({ lookupProviders: { ...data.settings.lookupProviders, [id]: v } }))}
                  onRetry={() => apply(A.dropLookups((l) => l.status !== 'found'))}
                  onClear={() => apply(A.dropLookups(() => true))}
                  onSecrets={setSecrets}
                />
                <CustomCategoriesCard
                  ids={data.customCategories.map((c) => c.id)}
                  onNew={() => setCategoryForm({})}
                  onEdit={(id) => setCategoryForm({ initial: data.customCategories.find((c) => c.id === id) })}
                  onDelete={(id) => apply(A.deleteCustomCategory(id))}
                />
                <OverridesCard count={overrideCount} onClear={() => apply(A.clearOverrides())} />
                <SubLabelRulesCard
                  rules={data.subLabelRules}
                  onUpsert={(r) => apply(A.upsertSubLabelRule(r))}
                  onDelete={(id) => apply(A.deleteSubLabelRule(id))}
                />
                <DataCard onReset={store.reset} />
              </div>
            )}
          </>
        )}
      </main>

      {pendingSave && (
        <ImportDialog
          fileName={pendingSave.name}
          onCancel={() => setPendingSave(null)}
          onChoose={(mode) => {
            void store.loadSave(pendingSave, mode);
            setPendingSave(null);
          }}
        />
      )}
      {logoFor && (
        <LogoPicker
          name={merchantName(logoFor, t)}
          domain={logoFor.domain}
          current={logoFor.logo}
          searchConfig={secrets}
          onPick={(logo) => apply(A.setLogo(logoFor.merchantKey, logo))}
          onDomain={(d) => apply(A.setMerchantDomain(logoFor.merchantKey, d))}
          onClose={() => setLogoFor(null)}
        />
      )}
      {categoryForm && (
        <CategoryForm
          initial={categoryForm.initial}
          existingIds={data.customCategories.map((c) => c.id)}
          onSave={(c) => apply(A.upsertCustomCategory(c))}
          onClose={() => setCategoryForm(null)}
        />
      )}
      <Toasts items={store.toasts} />
    </div>
  );
}

function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute -top-40 -left-32 h-[32rem] w-[32rem] rounded-full bg-violet-400/40 blur-3xl dark:bg-violet-600/25" />
      <div className="absolute top-1/3 -right-40 h-[36rem] w-[36rem] rounded-full bg-cyan-300/40 blur-3xl dark:bg-cyan-500/15" />
      <div className="absolute -bottom-40 left-1/4 h-[28rem] w-[28rem] rounded-full bg-rose-300/35 blur-3xl dark:bg-fuchsia-600/15" />
    </div>
  );
}
