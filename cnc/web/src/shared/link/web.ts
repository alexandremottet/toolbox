import { get, set } from 'idb-keyval';
import type { CncData, Revisioned } from '@toolbox/cnc-core';
import type { Link } from './types';

const KEY = 'cnc-data';

/** Plain web: data in IndexedDB (memory when unavailable), no machine. */
export function createWebLink(): Link {
  let mem: Revisioned = { rev: 0, data: null };
  const hasIdb = typeof indexedDB !== 'undefined';
  return {
    kind: 'web',
    machine: false,
    async loadData() {
      if (!hasIdb) return mem;
      try {
        return (await get<Revisioned>(KEY)) ?? { rev: 0, data: null };
      } catch {
        return mem;
      }
    },
    async saveData(rev: number, data: CncData) {
      mem = { rev: rev + 1, data };
      if (hasIdb) {
        try {
          await set(KEY, mem);
        } catch {}
      }
      return mem.rev;
    },
    send() {},
    snapshot: async () => null,
    subscribe: () => () => {},
    onUp: () => () => {},
  };
}
