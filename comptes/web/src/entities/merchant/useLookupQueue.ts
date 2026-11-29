import { pendingLookups, type AppData, type EnrichedOperation } from '@toolbox/comptes-core';
import { enabledLookupProviders, runLookups, type MerchantLookup } from '@toolbox/merchant-lookup';
import { useEffect, useMemo, useRef, useState } from 'react';
import { putLookups } from '../../shared/state/actions';

export interface LookupProgress {
  running: boolean;
  done: number;
  total: number;
  pending: number;
}

/** Results are written in batches: every write recomputes the whole analysis. */
const FLUSH_MS = 3000;

/** Background identification of unknown merchants; results are flushed into app data in small batches. */
export function useLookupQueue(
  data: AppData,
  ops: EnrichedOperation[],
  apply: (m: (d: AppData) => void) => void,
  loaded: boolean,
): LookupProgress {
  const pending = useMemo(() => pendingLookups(ops, data), [ops, data]);
  const providers = useMemo(() => enabledLookupProviders(data.settings.lookupProviders), [data.settings.lookupProviders]);
  const [progress, setProgress] = useState({ running: false, done: 0, total: 0 });
  const [round, setRound] = useState(0);
  const latest = useRef({ pending, providers });
  latest.current = { pending, providers };
  const enabled = loaded && data.settings.onlineLookup && providers.length > 0;
  const hasWork = pending.length > 0;

  useEffect(() => {
    if (!enabled || !hasWork) return;
    const ctrl = new AbortController();
    const queue = latest.current.pending;
    const batch: Record<string, MerchantLookup> = {};
    let done = 0;
    let lastFlush = Date.now();
    const flush = () => {
      lastFlush = Date.now();
      if (!Object.keys(batch).length) return;
      apply(putLookups({ ...batch }));
      for (const k of Object.keys(batch)) delete batch[k];
    };
    setProgress({ running: true, done: 0, total: queue.length });
    void runLookups(
      queue,
      (u) => fetch(u, { signal: ctrl.signal, referrerPolicy: 'no-referrer' }),
      (key, result) => {
        batch[key] = result;
        done++;
        setProgress({ running: true, done, total: queue.length });
        if (Date.now() - lastFlush >= FLUSH_MS) flush();
      },
      { signal: ctrl.signal, providers: latest.current.providers },
    ).finally(() => {
      flush();
      setProgress((p) => ({ ...p, running: false }));
      const queued = new Set(queue.map((q) => q.merchantKey));
      if (!ctrl.signal.aborted && latest.current.pending.some((q) => !queued.has(q.merchantKey))) setRound((r) => r + 1);
    });
    return () => ctrl.abort();
    // `round` restarts the queue for merchants that appeared while it was running.
  }, [enabled, hasWork, round, apply]);

  return { ...progress, pending: pending.length };
}
