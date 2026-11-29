import { get, set } from 'idb-keyval';
import { defaultPrepData } from './defaults';
import { normalizePrepData } from './normalize';
import type { PrepData } from './types';

/** Distinct from the CNC app key: the desktop serves every app on one origin. */
export const PREP_KEY = 'cnc-prep-data';

export interface KeyValue {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
}

export interface PrepStore {
  load(): Promise<PrepData>;
  save(data: PrepData): Promise<void>;
}

const idb: KeyValue = { get: (k) => get(k), set: (k, v) => set(k, v) };

/** IndexedDB when available, else memory. */
export function createPrepStore(backend?: KeyValue): PrepStore {
  const kv = backend ?? (typeof indexedDB !== 'undefined' ? idb : undefined);
  let mem: PrepData | null = null;
  return {
    async load() {
      if (!kv) return mem ?? defaultPrepData();
      try {
        return normalizePrepData(await kv.get(PREP_KEY));
      } catch {
        return mem ?? defaultPrepData();
      }
    },
    async save(data) {
      mem = data;
      if (!kv) return;
      await kv.set(PREP_KEY, data);
    },
  };
}
