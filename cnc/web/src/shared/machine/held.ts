import type { MachineApi } from './MachineProvider';

/** Waiting for cycle start: our pause, or GRBL Hold from a program M0 / door. */
export const isHeld = (m: Pick<MachineApi, 'job' | 'status'>): boolean =>
  m.job.state === 'paused' || m.status?.state === 'Hold' || m.status?.state === 'Door';
