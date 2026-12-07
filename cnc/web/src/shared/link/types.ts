import type { ClientMsg, CncData, GrblSim, HubMsg, HubSnapshot, JobProgram, Revisioned } from '@toolbox/cnc-core';

export interface ServerInfo {
  port: number;
  token: string;
  urls: string[];
  /** Read-only access: the code to type on the other computer, and the addresses that carry it. */
  monitorCode: string;
  monitorUrls: string[];
}

export interface ServerSettings {
  monitorCode: string;
  /** Start the server with the app. */
  autostart: boolean;
}

export interface SimControl {
  sim: GrblSim;
  /** Drops the simulated USB cable, as if unplugged. */
  unplug(): void;
}

/** Result of a search on the local network; `vpn` names the interface that made it refuse. */
export interface Discovery {
  vpn?: string;
  machines: { name: string; host: string }[];
}

export interface ServerControl {
  start(): Promise<ServerInfo>;
  stop(): Promise<void>;
  info(): Promise<ServerInfo | null>;
  settings(): Promise<ServerSettings>;
  setAutostart(on: boolean): Promise<void>;
}

/** Platform adapter: persisted data, machine hub and (desktop only) the phone server. */
export interface Link {
  kind: 'desktop' | 'remote' | 'web' | 'webserial';
  /** True when a machine hub is reachable (desktop, phone or Web Serial). */
  machine: boolean;
  /** Read-only view of a machine driven elsewhere: no data, no control but the stop. */
  role?: 'monitor';
  loadData(): Promise<Revisioned>;
  /** Resolves the new rev; throws ConflictError when rev is stale. */
  saveData(rev: number, data: CncData): Promise<number>;
  send(msg: ClientMsg): void;
  snapshot(): Promise<HubSnapshot | null>;
  /** The G-code the hub is streaming (or streamed last); absent where the hub lives in the tab. */
  jobProgram?(): Promise<JobProgram>;
  subscribe(cb: (msg: HubMsg) => void): () => void;
  /** Transport state (always true except for a dropped phone websocket). */
  onUp(cb: (up: boolean) => void): () => void;
  /** Web Serial only: asks the browser for a port (must run from a click handler). */
  requestPort?(): Promise<void>;
  server?: ServerControl;
  /** Desktop: opens the monitor of another machine's hub in its own window. */
  openMonitor?(machine: { host: string; code: string; name: string }): Promise<void>;
  /** Desktop: other hubs announced on the local network. Never searches while a VPN is up. */
  discover?(): Promise<Discovery>;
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
