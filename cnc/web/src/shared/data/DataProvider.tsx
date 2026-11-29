import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { defaultData, normalizeData, type CncData } from '@toolbox/cnc-core';
import { isConflict, useLink } from '../link';
import { useToast } from '../ui/Toast';

interface DataApi {
  data: CncData;
  /** Applies a change; saved after a short debounce. */
  update: (fn: (d: CncData) => CncData) => void;
  /** Replaces everything (import). */
  replace: (d: CncData) => void;
}

const Ctx = createContext<DataApi | null>(null);

export const useData = (): DataApi => {
  const v = useContext(Ctx);
  if (!v) throw new Error('DataProvider missing');
  return v;
};

const DEBOUNCE_MS = 400;

export function DataProvider({ children }: { children: ReactNode }) {
  const link = useLink();
  const toast = useToast();
  const [data, setData] = useState<CncData | null>(null);
  const latest = useRef<CncData | null>(null);
  const rev = useRef(0);
  const dirty = useRef(false);
  const saving = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const apply = (d: CncData) => {
    latest.current = d;
    setData(d);
  };

  const reload = useCallback(async () => {
    const r = await link.loadData();
    rev.current = r.rev;
    dirty.current = false;
    apply(r.data ? normalizeData(r.data) : defaultData());
  }, [link]);

  const flush = useCallback(async () => {
    if (saving.current) return;
    saving.current = true;
    try {
      while (dirty.current && latest.current) {
        dirty.current = false;
        try {
          rev.current = await link.saveData(rev.current, latest.current);
        } catch (e) {
          if (isConflict(e)) {
            await reload();
            toast('Modifié ailleurs, rechargé');
          } else toast('Échec de l’enregistrement');
        }
      }
    } finally {
      saving.current = false;
    }
  }, [link, reload, toast]);

  const schedule = useCallback(() => {
    dirty.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), DEBOUNCE_MS);
  }, [flush]);

  useEffect(() => {
    void reload().catch(() => {
      apply(defaultData());
      toast('Chargement impossible');
    });
  }, [reload, toast]);

  useEffect(
    () =>
      link.subscribe((m) => {
        if (m.t === 'data' && m.rev > rev.current && !saving.current && !dirty.current) void reload();
        if (m.t === 'snapshot' && m.snap.rev > rev.current && !saving.current && !dirty.current) void reload();
      }),
    [link, reload],
  );

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      if (dirty.current) void flush();
    },
    [flush],
  );

  const update = useCallback(
    (fn: (d: CncData) => CncData) => {
      if (!latest.current) return;
      apply(fn(latest.current));
      schedule();
    },
    [schedule],
  );
  const replace = useCallback(
    (d: CncData) => {
      apply(d);
      schedule();
    },
    [schedule],
  );

  if (!data) return <p className="p-6 text-muted">Chargement…</p>;
  return <Ctx.Provider value={{ data, update, replace }}>{children}</Ctx.Provider>;
}
