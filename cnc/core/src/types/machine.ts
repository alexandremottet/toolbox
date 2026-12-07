import type { CncData } from './template';

/* ---------- GRBL status ---------- */

export type MachineState = 'Idle' | 'Run' | 'Hold' | 'Jog' | 'Alarm' | 'Door' | 'Check' | 'Home' | 'Sleep' | 'Unknown';
export interface Xyz {
  x: number;
  y: number;
  z: number;
}
export interface MachineStatus {
  state: MachineState;
  /** Sub-state, e.g. Hold:0. */
  sub?: number;
  mpos: Xyz;
  wpos: Xyz;
  /** Work coordinate offset (last seen; GRBL sends it every few reports). */
  wco: Xyz;
  feed: number;
  spindle: number;
  /** Pin flags, e.g. "P" probe, "XYZ" limits. */
  pins: string;
}

/* ---------- hub protocol (desktop Rust hub ↔ UI clients) ---------- */

export type Realtime = 'status' | 'hold' | 'resume' | 'reset' | 'jogCancel' | 'spindleStop';

export type ClientMsg =
  | { t: 'ports' }
  | { t: 'connect'; port: string; baud: number }
  | { t: 'disconnect' }
  /** Line(s) sent ok-acked one by one; rejected while a job runs. */
  | { t: 'send'; lines: string[] }
  | { t: 'realtime'; cmd: Realtime }
  /** `startLine`/`preamble`: a resumed program (see `resumeFrom`), echoed in `JobInfo` for progress. */
  | { t: 'job.start'; name: string; gcode: string; startLine?: number; preamble?: number; sections?: JobSection[] }
  /** Soft reset + drop the queue. */
  | { t: 'job.stop' };

export interface PortInfo {
  name: string;
  label: string;
}

export type JobState = 'idle' | 'running' | 'paused' | 'done' | 'error' | 'stopped';

export interface JobInfo {
  state: JobState;
  name: string;
  acked: number;
  total: number;
  /** Resumed job: first original program line streamed after the preamble (`jobProgramLine`). */
  startLine?: number;
  /** Resumed job: lines of the preamble at the head of the streamed G-code. */
  preamble?: number;
  /** Epoch ms when the job started and, once it is done, stopped or in error, when it ended (set by the hub). */
  startedAt?: number;
  endedAt?: number;
  /** Run time without the holds, ms (desktop hub only): what a run profile is measured in. */
  activeMs?: number;
  error?: string;
}

export type HubMsg =
  | { t: 'ports'; ports: PortInfo[] }
  | { t: 'conn'; connected: boolean; port?: string; error?: string }
  /** Console traffic; `status` lines (<…>) are sent as `status` instead. */
  | { t: 'line'; dir: 'rx' | 'tx'; text: string }
  | { t: 'status'; raw: string }
  | { t: 'job'; job: JobInfo }
  /** Persisted data changed (another client saved). */
  | { t: 'data'; rev: number }
  /** First message on every (re)connect. */
  | { t: 'snapshot'; snap: HubSnapshot };

/** Full state sent to a client when it (re)connects, so a phone that drops wifi resyncs. */
export interface HubSnapshot {
  connected: boolean;
  port?: string;
  lastStatus?: string;
  job: JobInfo;
  rev: number;
  /** Hub clock (epoch ms): a client on another computer corrects its own with it for the job times. */
  now?: number;
}

/** G-code of the current (or last) job as streamed, for a client that did not start it. */
/** How long a program took on its last complete run: `marks[k]` = active ms once `(k + 1) / marks.length` of the lines were acknowledged. */
export interface RunProfile {
  total: number;
  marks: number[];
}

/** A .nc file run inside a program: `count` streamed lines from line `start`. */
export interface JobSection {
  name: string;
  start: number;
  count: number;
}

export interface JobProgram {
  lines: string[];
  profile?: RunProfile;
  /** The files the program runs, when it groups several. */
  sections?: JobSection[];
}

export interface Revisioned {
  rev: number;
  data: CncData | null;
}
