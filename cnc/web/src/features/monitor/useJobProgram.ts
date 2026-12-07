import { useEffect, useMemo, useState } from 'react';
import { analyzeGcode, type GcodeAnalysis, type JobInfo, type JobProgram } from '@toolbox/cnc-core';
import type { Link } from '../../shared/link';

/** The program the hub streams, fetched once per job, with its toolpath. */
export function useJobProgram(link: Link, job: JobInfo, up: boolean): { program: JobProgram; analysis: GcodeAnalysis } | null {
  const [program, setProgram] = useState<JobProgram | null>(null);
  const key = job.state === 'idle' ? null : `${job.name}/${job.startedAt ?? ''}/${job.total}`;
  useEffect(() => {
    setProgram(null);
    if (key === null || !up || !link.jobProgram) return;
    let live = true;
    link
      .jobProgram()
      .then((p) => live && setProgram(p))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [link, key, up]);
  return useMemo(() => (program && program.lines.length ? { program, analysis: analyzeGcode(program.lines.join('\n')) } : null), [program]);
}
