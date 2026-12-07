// Remaining time of a running job: from the last run of the same program when the hub has one, else from the G-code estimate.
import { segmentsDone, type Toolpath } from './gcode';
import type { JobInfo, RunProfile } from './types';

export interface Remaining {
  ms: number;
  /** True when it comes from a previous run of this program, false for the corrected estimate. */
  measured: boolean;
}

export interface RemainingSources {
  profile?: RunProfile | null;
  /** Toolpath of the program, for the estimate. */
  path?: Toolpath | null;
  /** Line of `path` reached; the acknowledged lines by default (differs for a resumed job). */
  line?: number;
  /** Line of `path` the job started from. */
  startLine?: number;
  /** Run time so far, when the hub gives no `activeMs`. */
  elapsedMs?: number | null;
}

const MIN_RATIO = 0.5;
const MAX_RATIO = 4;
/** Below this the measured pace is noise (spindle start, first rapid). */
const MIN_SAMPLE_S = 10;

/** Active time the recorded run had spent once `acked` lines were acknowledged. */
export function profileAt(profile: RunProfile, acked: number): number {
  const n = profile.marks.length;
  if (!n || !profile.total) return 0;
  const pos = Math.max(0, Math.min(n, (acked * n) / profile.total));
  const k = Math.floor(pos);
  const before = k > 0 ? profile.marks[k - 1]! : 0;
  const after = k < n ? profile.marks[k]! : before;
  return before + (after - before) * (pos - k);
}

const pathSeconds = (path: Toolpath, line: number): number => {
  const k = segmentsDone(path, line);
  return k > 0 ? (path.time[k - 1] ?? 0) : 0;
};

export function remainingMs(job: Pick<JobInfo, 'state' | 'acked' | 'total' | 'activeMs'>, src: RemainingSources): Remaining | null {
  if (job.state !== 'running' && job.state !== 'paused') return null;
  const { profile, path } = src;
  if (profile && profile.total === job.total && profile.marks.length) {
    return { ms: Math.max(0, profile.marks[profile.marks.length - 1]! - profileAt(profile, job.acked)), measured: true };
  }
  if (!path || !path.count) return null;
  const done = pathSeconds(path, src.line ?? job.acked);
  const sample = done - pathSeconds(path, src.startLine ?? 0);
  const spent = job.activeMs ?? src.elapsedMs ?? null;
  // The estimate ignores acceleration: the pace seen so far says by how much.
  const ratio = spent !== null && sample >= MIN_SAMPLE_S ? Math.min(MAX_RATIO, Math.max(MIN_RATIO, spent / 1000 / sample)) : 1;
  return { ms: Math.max(0, (path.time[path.count - 1] ?? 0) - done) * ratio * 1000, measured: false };
}
