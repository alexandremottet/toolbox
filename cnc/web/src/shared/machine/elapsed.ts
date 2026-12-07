import { useEffect, useState } from 'react';
import type { JobInfo } from '@toolbox/cnc-core';

/** "4:07" or "1:02:09": whole seconds, since a stopwatch needs more than formatDuration's minutes. */
export function formatStopwatch(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** "≈ 12:30" for an estimate, "12:30" when it comes from a previous run. */
export const formatRemaining = (r: { ms: number; measured: boolean }): string => `${r.measured ? '' : '≈ '}${formatStopwatch(r.ms)}`;

/** Run time of a job from the hub's clock: live while active, frozen once ended; null without `startedAt`. `skew` = hub clock minus this one. */
export function useJobElapsed(job: Pick<JobInfo, 'state' | 'startedAt' | 'endedAt'>, skew = 0): number | null {
  const [now, setNow] = useState(() => Date.now());
  const ticking = job.startedAt !== undefined && job.endedAt === undefined && (job.state === 'running' || job.state === 'paused');
  useEffect(() => {
    if (!ticking) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [ticking]);
  if (job.startedAt === undefined) return null;
  return (job.endedAt ?? now + skew) - job.startedAt;
}
