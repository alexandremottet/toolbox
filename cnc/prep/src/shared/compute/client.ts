import { type ComputeRequest, type ComputeResult, runCompute } from './run';

export type { ComputeRequest, ComputeResult, PlacedInstance, VariantSummary } from './run';

let worker: Worker | null = null;

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  try {
    worker ??= new Worker(new URL('./compute.worker.ts', import.meta.url), { type: 'module' });
    return worker;
  } catch {
    return null;
  }
}

/** Async so the UI can show a computing state; off the main thread when a Worker exists. */
export function compute(req: ComputeRequest): Promise<ComputeResult> {
  const w = getWorker();
  if (!w) return new Promise((res, rej) => setTimeout(() => { try { res(runCompute(req)); } catch (e) { rej(e); } }, 0));
  return new Promise((res, rej) => {
    const done = (e: MessageEvent<{ ok: boolean; result?: ComputeResult; error?: string }>) => {
      w.removeEventListener('message', done);
      if (e.data.ok && e.data.result) res(e.data.result);
      else rej(new Error(e.data.error ?? 'Calcul impossible'));
    };
    w.addEventListener('message', done);
    w.postMessage(req);
  });
}
