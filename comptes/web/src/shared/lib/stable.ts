import { useRef } from 'react';

/** Structural equality for plain data (objects, arrays, primitives). */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/**
 * Keeps the previous object for items whose content did not change (and the previous array when none did),
 * so memoised rows skip rendering when derived lists are recomputed.
 */
export function useStableItems<T extends object>(items: T[], key: (item: T) => string): T[] {
  const prev = useRef<{ input: T[]; output: T[]; byKey: Map<string, T> }>(undefined);
  if (prev.current?.input === items) return prev.current.output;
  const before = prev.current;
  const byKey = new Map<string, T>();
  const output = items.map((item) => {
    const old = before?.byKey.get(key(item));
    const kept = old && deepEqual(old, item) ? old : item;
    byKey.set(key(item), kept);
    return kept;
  });
  const unchanged = !!before && before.output.length === output.length && output.every((o, i) => o === before.output[i]);
  prev.current = { input: items, output: unchanged ? before.output : output, byKey };
  return prev.current.output;
}

/** Previous object when every field is still the same reference. */
export function useStableObject<T extends object>(value: T): T {
  const prev = useRef<T>(undefined);
  const p = prev.current as Record<string, unknown> | undefined;
  const v = value as Record<string, unknown>;
  const keys = Object.keys(v);
  if (!p || keys.length !== Object.keys(p).length || keys.some((k) => v[k] !== p[k])) prev.current = value;
  return prev.current!;
}

/** Previous value while structurally equal; for small data only. */
export function useStableValue<T>(value: T): T {
  const prev = useRef<{ v: T }>(undefined);
  if (!prev.current || !deepEqual(prev.current.v, value)) prev.current = { v: value };
  return prev.current.v;
}
