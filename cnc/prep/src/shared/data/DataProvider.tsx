import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useToast } from '../ui/Toast';
import { defaultPrepData } from './defaults';
import type { PrepStore } from './store';
import type { PrepData, PrepProject } from './types';

interface DataApi {
  data: PrepData;
  /** Applies a change; saved after a short debounce. */
  update: (fn: (d: PrepData) => PrepData) => void;
  /** Patches one project (bumps updatedAt). */
  patch: (id: string, fn: (p: PrepProject) => PrepProject) => void;
}

const Ctx = createContext<DataApi | null>(null);

export const useData = (): DataApi => {
  const v = useContext(Ctx);
  if (!v) throw new Error('DataProvider missing');
  return v;
};

const DEBOUNCE_MS = 400;

export function DataProvider({ store, children }: { store: PrepStore; children: ReactNode }) {
  const toast = useToast();
  const [data, setData] = useState<PrepData | null>(null);
  const latest = useRef<PrepData | null>(null);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (!dirty.current || !latest.current) return;
    dirty.current = false;
    try {
      await store.save(latest.current);
    } catch {
      toast('Échec de l’enregistrement');
    }
  }, [store, toast]);

  useEffect(() => {
    let live = true;
    store
      .load()
      .catch(() => {
        toast('Chargement impossible');
        return defaultPrepData();
      })
      .then((d) => {
        if (!live) return;
        latest.current = d;
        setData(d);
      });
    return () => {
      live = false;
    };
  }, [store, toast]);

  useEffect(
    () => () => {
      void flush();
    },
    [flush],
  );

  const update = useCallback(
    (fn: (d: PrepData) => PrepData) => {
      if (!latest.current) return;
      latest.current = fn(latest.current);
      setData(latest.current);
      dirty.current = true;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), DEBOUNCE_MS);
    },
    [flush],
  );

  const patch = useCallback(
    (pid: string, fn: (p: PrepProject) => PrepProject) =>
      update((d) => ({ ...d, projects: d.projects.map((p) => (p.id === pid ? { ...fn(p), updatedAt: Date.now() } : p)) })),
    [update],
  );

  if (!data) return <p className="p-6 text-c-muted">Chargement…</p>;
  return <Ctx.Provider value={{ data, update, patch }}>{children}</Ctx.Provider>;
}
