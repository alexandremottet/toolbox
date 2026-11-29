import type { Account } from '@toolbox/comptes-core';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Download,
  FilePlus2,
  FolderOpen,
  LayoutGrid,
  Languages,
  Layers,
  ListOrdered,
  Moon,
  Settings2,
  Store,
  Sun,
  SunMoon,
  Tags,
  type LucideIcon,
} from 'lucide-react';
import { launcherUrl } from '@toolbox/platform';
import { useI18n, type MessageKey } from '../shared/i18n';
import type { Mode } from '@toolbox/theme';
import { useFormat } from '../shared/lib/format';
import { shiftMonth } from '../shared/state/period';
import { SearchInput } from '../shared/ui/SearchInput';

export type Tab = 'overview' | 'categories' | 'brands' | 'operations' | 'extracts' | 'settings';
export type Theme = Mode;

const TABS: { id: Tab; icon: LucideIcon }[] = [
  { id: 'overview', icon: BarChart3 },
  { id: 'categories', icon: Tags },
  { id: 'brands', icon: Store },
  { id: 'operations', icon: ListOrdered },
  { id: 'extracts', icon: Layers },
  { id: 'settings', icon: Settings2 },
];
const LAUNCHER = launcherUrl();
const THEME_ICON: Record<Theme, LucideIcon> = { system: SunMoon, light: Sun, dark: Moon };

interface Props {
  hasData: boolean;
  tab: Tab;
  period: string;
  years: string[];
  /** Months with operations, newest first (`YYYY-MM`). */
  months: string[];
  account: string;
  accounts: Account[];
  theme: Theme;
  query: string;
  onQuery: (q: string) => void;
  onTab: (t: Tab) => void;
  onPeriod: (p: string) => void;
  onAccount: (a: string) => void;
  onAddExtract: () => void;
  onImport: () => void;
  onExport: () => void;
  onTheme: () => void;
}

export function Header(p: Props) {
  const { t, lang, setLang } = useI18n();
  const f = useFormat();
  const ThemeIcon = THEME_ICON[p.theme];
  const prev = shiftMonth(p.period, p.months, -1);
  const next = shiftMonth(p.period, p.months, 1);
  const isMonth = p.period.startsWith('m');
  return (
    <header className="sticky top-0 z-30 border-b border-white/50 bg-white/40 backdrop-blur-2xl dark:border-white/5 dark:bg-slate-950/40">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
        <div className="flex items-center gap-2">
          {LAUNCHER && (
            <a className="btn px-2" href={LAUNCHER} title={t('app.launcher')} aria-label={t('app.launcher')}>
              <LayoutGrid className="h-4 w-4" />
            </a>
          )}
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-8 w-8" />
          <span className="text-lg font-semibold tracking-tight">{t('app.title')}</span>
        </div>
        {p.hasData && (
          <div className="flex flex-wrap items-center gap-2">
            {isMonth && (
              <button
                className="btn px-2"
                disabled={!prev}
                onClick={() => prev && p.onPeriod(prev)}
                aria-label={t('period.prevMonth')}
                title={t('period.prevMonth')}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}
            <select className="field" value={p.period} onChange={(e) => p.onPeriod(e.target.value)} aria-label="Period">
              <option value="last12">{t('period.last12')}</option>
              <option value="all">{t('period.all')}</option>
              <optgroup label={t('period.years')}>
                {p.years.map((y) => (
                  <option key={y} value={`y${y}`}>
                    {y}
                  </option>
                ))}
              </optgroup>
              <optgroup label={t('period.months')}>
                {p.months.map((m) => (
                  <option key={m} value={`m${m}`}>
                    {f.monthLong(m)}
                  </option>
                ))}
              </optgroup>
            </select>
            {isMonth && (
              <button
                className="btn px-2"
                disabled={!next}
                onClick={() => next && p.onPeriod(next)}
                aria-label={t('period.nextMonth')}
                title={t('period.nextMonth')}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
            {p.accounts.length > 1 && (
              <select className="field" value={p.account} onChange={(e) => p.onAccount(e.target.value)} aria-label="Account">
                <option value="">{t('account.all')}</option>
                {p.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            )}
            <SearchInput value={p.query} onChange={p.onQuery} placeholder={t('search.globalPh')} />
          </div>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button className="btn-primary" onClick={p.onAddExtract}>
            <FilePlus2 className="h-4 w-4" /> {t('action.addExtract')}
          </button>
          <button className="btn" onClick={p.onImport} title={t('action.importHint')}>
            <FolderOpen className="h-4 w-4" /> {t('action.import')}
          </button>
          <button className="btn" onClick={p.onExport} disabled={!p.hasData} title={t('action.exportHint')}>
            <Download className="h-4 w-4" /> {t('action.export')}
          </button>
          <button className="btn" onClick={() => setLang(lang === 'fr' ? 'en' : 'fr')} title={t('lang.toggle')}>
            <Languages className="h-4 w-4" /> {lang.toUpperCase()}
          </button>
          <button
            className="btn"
            onClick={p.onTheme}
            title={t('theme.toggle', { theme: p.theme })}
            aria-label={t('theme.toggle', { theme: p.theme })}
          >
            <ThemeIcon className="h-4 w-4" />
          </button>
        </div>
      </div>
      {p.hasData && (
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2">
          {TABS.map(({ id, icon: Icon }) => (
            <button
              key={id}
              onClick={() => p.onTab(id)}
              aria-current={p.tab === id ? 'page' : undefined}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-medium transition ${
                p.tab === id
                  ? 'bg-white/80 text-slate-900 shadow-sm dark:bg-white/15 dark:text-white'
                  : 'text-slate-500 hover:bg-white/50 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t(`tab.${id}` as MessageKey)}
            </button>
          ))}
        </nav>
      )}
    </header>
  );
}
