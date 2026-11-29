import {
  addExtract,
  createEmptyAppData,
  OVERLAP_MIN_CONFIDENCE,
  mergeAppData,
  normalizeAppData,
  parseAppData,
  removeExtract,
  serializeAppData,
  type AppData,
} from '@toolbox/comptes-core';
import { decodeOfx, parseOfx } from '@toolbox/ofx';
import { get, set } from 'idb-keyval';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import { createFormatters } from '../lib/format';
import { deepEqual } from '../lib/stable';
import { compactUi, pickUi, readUrlUi, UI_DEFAULTS, writeUrlUi, type SetUi, type Ui } from './ui';

const KEY = 'comptes-app-data';

export interface Toast {
  id: number;
  kind: 'ok' | 'warn' | 'error';
  text: string;
}

export interface Store {
  data: AppData;
  loaded: boolean;
  ui: Ui;
  setUi: SetUi;
  apply: (mutate: (d: AppData) => void) => void;
  importExtracts: (files: File[]) => Promise<void>;
  loadSave: (file: File, mode: 'replace' | 'merge') => Promise<void>;
  exportSave: (analysis: unknown) => void;
  deleteExtract: (id: string) => void;
  reset: () => void;
  toasts: Toast[];
}

const Ctx = createContext<Store | null>(null);

export const useStore = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  return s;
};

const download = (name: string, content: string) => {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/**
 * Writable copy for mutators: small sections are copied, operations, lookups and logo values are shared,
 * so unchanged rows keep their identity and memoised components skip rendering.
 */
const draftOf = (d: AppData): AppData => ({
  ...d,
  accounts: Object.fromEntries(Object.entries(d.accounts).map(([k, a]) => [k, { ...a }])),
  extracts: d.extracts.map((e) => ({ ...e })),
  hiddenOps: [...d.hiddenOps],
  overrides: {
    merchantCategory: { ...d.overrides.merchantCategory },
    opCategory: { ...d.overrides.opCategory },
    merchantDomain: { ...d.overrides.merchantDomain },
    merchantLabel: { ...d.overrides.merchantLabel },
    opSubLabel: { ...d.overrides.opSubLabel },
  },
  settings: { ...d.settings, selfNames: [...d.settings.selfNames], lookupProviders: { ...d.settings.lookupProviders } },
  lookups: { ...d.lookups },
  customCategories: d.customCategories.map((c) => ({ ...c })),
  subLabelRules: d.subLabelRules.map((r) => ({ ...r })),
  logos: { ...d.logos },
});

/** Unchanged sections keep their previous reference, so context consumers and memoised views skip. */
const keepUnchanged = (prev: AppData, next: AppData): AppData =>
  Object.fromEntries(
    Object.entries(next).map(([k, v]) => [k, deepEqual(v, prev[k as keyof AppData]) ? prev[k as keyof AppData] : v]),
  ) as unknown as AppData;

const withUi = (stored: Record<string, string> | undefined, url: Partial<Ui>): Ui => ({ ...UI_DEFAULTS, ...pickUi(stored), ...url });

export function StoreProvider({ children }: { children: ReactNode }) {
  const { t, locale } = useI18n();
  const [data, setData] = useState<AppData>(createEmptyAppData);
  // Read once at mount: writeUrlUi strips defaults before saved data finishes loading.
  const [urlUi] = useState(readUrlUi);
  const [ui, setUiState] = useState<Ui>(() => withUi(undefined, urlUi));
  const [loaded, setLoaded] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    get<AppData>(KEY)
      .then((saved) => {
        if (!saved) return;
        const d = normalizeAppData(saved);
        setData(d);
        setUiState(withUi(d.ui, urlUi));
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => writeUrlUi(ui), [ui]);

  useEffect(() => {
    if (!loaded) return;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void set(KEY, { ...data, ui: compactUi(ui) }).catch(() => {}), 400);
  }, [data, ui, loaded]);

  const toast = useCallback((kind: Toast['kind'], text: string) => {
    const id = Date.now() + Math.random();
    setToasts((all) => [...all, { id, kind, text }]);
    // Warnings stay longer: they ask the user to check something.
    setTimeout(() => setToasts((all) => all.filter((x) => x.id !== id)), kind === 'warn' ? 20000 : 5000);
  }, []);

  const setUi = useCallback<SetUi>((patch) => setUiState((prev) => ({ ...prev, ...patch })), []);

  const apply = useCallback((mutate: (d: AppData) => void) => {
    setData((prev) => {
      const next = draftOf(prev);
      mutate(next);
      return { ...keepUnchanged(prev, next), updatedAt: new Date().toISOString() };
    });
  }, []);

  const importExtracts = useCallback(
    async (files: File[]) => {
      const parsed = await Promise.all(
        files.map(async (f) => {
          try {
            return { f, p: parseOfx(decodeOfx(new Uint8Array(await f.arrayBuffer()))) };
          } catch (e) {
            toast('error', `${f.name}: ${(e as Error).message}`);
            return undefined;
          }
        }),
      );
      setData((prev) => {
        let current = prev;
        for (const item of parsed) {
          if (!item) continue;
          const r = addExtract(current, item.f.name, item.p);
          current = r.data;
          const file = item.f.name;
          const f = createFormatters(locale);
          const span = (o: { from: string; to: string }) => ({ from: f.date(o.from), to: f.date(o.to) });
          const trusted = r.report.overlaps.filter((o) => o.confidence >= OVERLAP_MIN_CONFIDENCE);
          const imported = t('toast.imported', { file, added: r.report.added, dup: r.report.duplicates });
          toast('ok', [imported, ...trusted.map((o) => t('toast.overlapOk', { ...span(o), pct: f.pct(o.confidence, 0) }))].join(' · '));
          if (r.report.fitIdChanged) toast('warn', t('toast.fitIdChanged', { file, n: r.report.fitIdChanged }));
          for (const o of r.report.overlaps)
            if (o.confidence < OVERLAP_MIN_CONFIDENCE)
              toast(
                'warn',
                t('toast.overlapLow', { file, ...span(o), matched: o.matched, expected: o.expected, pct: f.pct(o.confidence, 0) }),
              );
        }
        return current;
      });
    },
    [toast, t, locale],
  );

  const loadSave = useCallback(
    async (file: File, mode: 'replace' | 'merge') => {
      try {
        const incoming = parseAppData(await file.text());
        setData((prev) => (mode === 'merge' ? mergeAppData(prev, incoming) : incoming));
        if (mode === 'replace') setUiState(withUi(incoming.ui, {}));
        toast('ok', t(mode === 'merge' ? 'toast.merged' : 'toast.loaded', { file: file.name, n: incoming.operations.length }));
      } catch (e) {
        toast('error', `${file.name}: ${(e as Error).message}`);
      }
    },
    [toast, t],
  );

  const exportSave = useCallback(
    (analysis: unknown) =>
      download(`comptes-${new Date().toISOString().slice(0, 10)}.comptes.json`, serializeAppData({ ...data, ui: compactUi(ui) }, analysis)),
    [data, ui],
  );

  const deleteExtract = useCallback((id: string) => setData((d) => removeExtract(d, id)), []);
  const reset = useCallback(() => {
    setData(createEmptyAppData());
    setUiState({ ...UI_DEFAULTS });
  }, []);

  const value = useMemo<Store>(
    () => ({ data, loaded, ui, setUi, apply, importExtracts, loadSave, exportSave, deleteExtract, reset, toasts }),
    [data, loaded, ui, setUi, apply, importExtracts, loadSave, exportSave, deleteExtract, reset, toasts],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
