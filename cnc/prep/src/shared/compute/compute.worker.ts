import { type ComputeRequest, runCompute } from './run';

const ctx = self as unknown as { onmessage: ((e: MessageEvent<ComputeRequest>) => void) | null; postMessage: (m: unknown) => void };
ctx.onmessage = (e) => {
  try {
    ctx.postMessage({ ok: true, result: runCompute(e.data) });
  } catch (err) {
    ctx.postMessage({ ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
