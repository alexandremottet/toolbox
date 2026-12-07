import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { includeLines, includedFiles, type NcInclude } from '@toolbox/cnc-core';
import { useData } from '../data';
import { useNc } from './NcProvider';

type Includes = Record<string, NcInclude>;
const NONE: Includes = {};
const Ctx = createContext<Includes>(NONE);

/** Imported files the programs run, ready for the compiler; a file not on this device is absent. */
export const useNcIncludes = (): Includes => useContext(Ctx);

/** Keeps in memory the text of the .nc files a program refers to, and only those. */
export function NcIncludesProvider({ children }: { children: ReactNode }) {
  const { data } = useData();
  const { files, text } = useNc();
  const names = useMemo(() => includedFiles(data).join('\n'), [data]);
  const [loaded, setLoaded] = useState<{ key: string; value: Includes }>({ key: '', value: NONE });
  const wanted = useMemo(() => files.filter((f) => names.split('\n').includes(f.name)), [files, names]);
  const key = wanted.map((f) => `${f.id}:${f.importedAt}`).join('|');

  useEffect(() => {
    let live = true;
    void Promise.all(wanted.map(async (f) => [f.name, await text(f.id), f.issues.filter((i) => i.level === 'danger').length] as const)).then((list) => {
      if (!live) return;
      const value: Includes = {};
      for (const [name, t, dangers] of list) if (t !== null) value[name] = { lines: includeLines(t), dangers };
      setLoaded({ key, value });
    });
    return () => {
      live = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return <Ctx.Provider value={loaded.value}>{children}</Ctx.Provider>;
}
