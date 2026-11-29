import type { MachineApi } from './MachineProvider';

/** Why a job or a machine move cannot start now, or null when it can (connected, Idle, no job). */
export function runBlocker(m: Pick<MachineApi, 'up' | 'connected' | 'job' | 'status'>): string | null {
  if (!(m.up && m.connected)) return 'Machine non connectée';
  if (m.job.state === 'running' || m.job.state === 'paused' || m.status?.state !== 'Idle') return 'Machine non prête (Idle requis)';
  return null;
}
