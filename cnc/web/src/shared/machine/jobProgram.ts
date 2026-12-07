import { useEffect, useState } from 'react';
import type { JobInfo, JobProgram } from '@toolbox/cnc-core';
import type { Link } from '../link';

/** What the hub holds on the job it streams (lines, last run), fetched once per job; null where the hub has none. */
export function useJobProgram(link: Link, job: Pick<JobInfo, 'state' | 'name' | 'startedAt' | 'total'>, up: boolean): JobProgram | null {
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
  return program;
}
