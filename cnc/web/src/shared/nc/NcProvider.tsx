import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { del, get, set } from 'idb-keyval';
import { analyzeGcode, formatSeconds, newId, type ProgramRef, type GcodeAnalysis, type GcodeIssue, type GcodeTool, type Vec3 } from '@toolbox/cnc-core';

/** Imported .nc file as listed; its text lives apart (several MB) and stays on this device. */
export interface NcFile {
  id: string;
  name: string;
  bytes: number;
  importedAt: number;
  lineCount: number;
  seconds: number;
  tools: GcodeTool[];
  issues: GcodeIssue[];
  cutBounds: { min: Vec3; max: Vec3 } | null;
  noCode: boolean;
}

interface NcApi {
  files: NcFile[];
  /** Imports files; a file with the same name replaces the previous one. */
  add: (files: File[]) => Promise<NcFile[]>;
  remove: (id: string) => Promise<void>;
  text: (id: string) => Promise<string | null>;
}

const INDEX = 'cnc-nc-index';
const textKey = (id: string) => `cnc-nc:${id}`;
const MAX_BYTES = 50 * 1024 * 1024;

/** IndexedDB, or memory when unavailable (tests, private windows). */
function createStore() {
  const mem = new Map<string, unknown>();
  const idb = typeof indexedDB !== 'undefined';
  return {
    async get<T>(k: string): Promise<T | undefined> {
      if (idb) {
        try {
          return await get<T>(k);
        } catch {}
      }
      return mem.get(k) as T | undefined;
    },
    async set(k: string, v: unknown): Promise<void> {
      mem.set(k, v);
      if (idb) {
        try {
          await set(k, v);
        } catch {}
      }
    },
    async del(k: string): Promise<void> {
      mem.delete(k);
      if (idb) {
        try {
          await del(k);
        } catch {}
      }
    },
  };
}

const Ctx = createContext<NcApi | null>(null);

export const useNc = (): NcApi => {
  const v = useContext(Ctx);
  if (!v) throw new Error('NcProvider missing');
  return v;
};

export const metaOf = (id: string, name: string, bytes: number, a: GcodeAnalysis): NcFile => ({
  id,
  name,
  bytes,
  importedAt: Date.now(),
  lineCount: a.lineCount,
  seconds: a.seconds,
  tools: a.tools,
  issues: a.issues,
  cutBounds: a.cutBounds,
  noCode: a.noCode,
});

export function NcProvider({ children }: { children: ReactNode }) {
  const store = useMemo(createStore, []);
  const [files, setFiles] = useState<NcFile[]>([]);
  const latest = useRef<NcFile[]>([]);

  const save = useCallback(
    async (next: NcFile[]) => {
      latest.current = next;
      setFiles(next);
      await store.set(INDEX, next);
    },
    [store],
  );

  useEffect(() => {
    void store.get<NcFile[]>(INDEX).then((v) => {
      if (Array.isArray(v) && latest.current.length === 0) {
        latest.current = v;
        setFiles(v);
      }
    });
  }, [store]);

  const add = useCallback(
    async (list: File[]) => {
      const added: NcFile[] = [];
      let next = latest.current;
      for (const f of list) {
        if (f.size > MAX_BYTES) throw new Error(`${f.name} : fichier trop gros (${Math.round(f.size / 1e6)} Mo, 50 Mo max).`);
        const text = await f.text();
        const id = next.find((x) => x.name === f.name)?.id ?? newId();
        const meta = metaOf(id, f.name, f.size, analyzeGcode(text));
        await store.set(textKey(id), text);
        next = [...next.filter((x) => x.id !== id), meta].sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }));
        added.push(meta);
      }
      await save(next);
      return added;
    },
    [save, store],
  );

  const remove = useCallback(
    async (id: string) => {
      await store.del(textKey(id));
      await save(latest.current.filter((x) => x.id !== id));
    },
    [save, store],
  );

  const text = useCallback(async (id: string) => (await store.get<string>(textKey(id))) ?? null, [store]);

  const api = useMemo(() => ({ files, add, remove, text }), [files, add, remove, text]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

/** Text and full analysis of one file, loaded on demand. */
export function useNcProgram(id: string | undefined): { text: string; analysis: GcodeAnalysis } | null | 'loading' {
  const { text } = useNc();
  const [state, setState] = useState<{ id: string; v: { text: string; analysis: GcodeAnalysis } | null } | null>(null);
  useEffect(() => {
    if (!id) return;
    let live = true;
    void text(id).then((t) => {
      if (live) setState({ id, v: t === null ? null : { text: t, analysis: analyzeGcode(t) } });
    });
    return () => {
      live = false;
    };
  }, [id, text]);
  if (!id) return null;
  return state?.id === id ? state.v : 'loading';
}

export const formatDuration = formatSeconds;

/** Files as the machine actions see them. */
export const programRefs = (files: NcFile[]): ProgramRef[] =>
  files.map((f) => ({ id: f.id, name: f.name, lineCount: f.lineCount, seconds: f.seconds, dangers: f.issues.filter((i) => i.level === 'danger').length, noCode: f.noCode }));

/** Tools of a file, with the diameters a Fusion setup sheet imported alongside gives (op files name only T). */
export function toolsOf(file: NcFile, files: NcFile[]): GcodeTool[] {
  return file.tools.map((t) =>
    t.diameter ? t : { ...t, ...files.flatMap((f) => f.tools).find((x) => x.number === t.number && x.diameter), number: t.number },
  );
}

export function toolsLabel(tools: GcodeTool[]): string {
  return tools.map((t) => `T${t.number}${t.diameter ? ` Ø${t.diameter}` : ''}`).join(', ');
}
