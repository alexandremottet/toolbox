import type { ClientMsg, CncData, GrblSim, HubMsg, HubSnapshot, Revisioned } from '@toolbox/cnc-core';

export interface ServerInfo {
  port: number;
  token: string;
  urls: string[];
}

export interface SimControl {
  sim: GrblSim;
  /** Drops the simulated USB cable, as if unplugged. */
  unplug(): void;
}

export interface ServerControl {
  start(): Promise<ServerInfo>;
  stop(): Promise<void>;
  info(): Promise<ServerInfo | null>;
}

/** Platform adapter: persisted data, machine hub and (desktop only) the phone server. */
export interface Link {
  kind: 'desktop' | 'remote' | 'web' | 'webserial';
  /** True when a machine hub is reachable (desktop, phone or Web Serial). */
  machine: boolean;
  loadData(): Promise<Revisioned>;
  /** Resolves the new rev; throws ConflictError when rev is stale. */
  saveData(rev: number, data: CncData): Promise<number>;
  send(msg: ClientMsg): void;
  snapshot(): Promise<HubSnapshot | null>;
  subscribe(cb: (msg: HubMsg) => void): () => void;
  /** Transport state (always true except for a dropped phone websocket). */
  onUp(cb: (up: boolean) => void): () => void;
  /** Web Serial only: asks the browser for a port (must run from a click handler). */
  requestPort?(): Promise<void>;
  server?: ServerControl;
  /** Dev only: the GRBL simulator behind this link. */
  sim?: SimControl;
  /** Desktop: the user tried to quit while a job runs (the shell refused). */
  onCloseBlocked?(cb: () => void): () => void;
}

export class ConflictError extends Error {
  constructor() {
    super('conflict');
  }
}

export const isConflict = (e: unknown): boolean => e instanceof ConflictError || String((e as Error)?.message ?? e).includes('conflict');
