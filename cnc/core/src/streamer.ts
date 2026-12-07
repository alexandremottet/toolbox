// Transport-agnostic GRBL hub (send-response streaming, jobs, polling), mirrors the Rust hub.
import type { ClientMsg, HubMsg, HubSnapshot, JobInfo, JobState, Realtime } from './types';

/** Strips `;` and `(…)` comments (keeps `(MSG,…)`), whitespace; null for blank or `%` lines. */
export function cleanGcodeLine(raw: string): string | null {
  let out = '';
  let i = 0;
  while (i < raw.length) {
    const c = raw[i]!;
    if (c === ';') break;
    if (c === '(') {
      const close = raw.indexOf(')', i);
      const end = close < 0 ? raw.length : close + 1;
      const comment = raw.slice(i, end);
      if (comment.length > 4 && comment.slice(1).toUpperCase().startsWith('MSG,')) out += comment;
      i = end;
      continue;
    }
    out += c;
    i++;
  }
  const line = out.trim();
  return line !== '' && line !== '%' ? line : null;
}

export function cleanGcode(gcode: string): string[] {
  return gcode.split(/\r?\n|\r/).flatMap((l) => cleanGcodeLine(l) ?? []);
}

/** Lines of a file run inside a larger program: its own program end (M2, M30) is dropped so the rest still runs. */
export function includeLines(gcode: string): string[] {
  return cleanGcode(gcode).flatMap((l) => {
    const s = l.replace(/(?<![A-Z\d.])M0*(?:2|30)(?![\d.])/gi, '').trim();
    return s ? [s] : [];
  });
}

export const REALTIME_BYTES: Record<Realtime, number> = { status: 0x3f, hold: 0x21, resume: 0x7e, reset: 0x18, jogCancel: 0x85, spindleStop: 0x9e };

const STATUS_MIN_GAP = 100;
const BOOT_GRACE = 2500;
const MAX_LINE = 4096;

export interface GrblHubOptions {
  write: (bytes: Uint8Array) => void;
  emit: (m: HubMsg) => void;
  now?: () => number;
}

const count = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;
const active = (s: JobState): boolean => s === 'running' || s === 'paused';
const idleJob = (): JobInfo => ({ state: 'idle', name: '', acked: 0, total: 0 });

export class GrblHub {
  private readonly out: (bytes: Uint8Array) => void;
  private readonly emit: (m: HubMsg) => void;
  private readonly now: () => number;
  private readonly enc = new TextEncoder();
  private port: string | undefined;
  private ready = false;
  private openedAt = 0;
  private buf = '';
  private queue: string[] = [];
  private job: JobInfo = idleJob();
  private jobLines: string[] = [];
  private jobNext = 0;
  private jobDirty = false;
  private inflight: { line: string; isJob: boolean } | null = null;
  private lastStatus: string | undefined;
  private lastStatusAt: number | undefined;

  constructor(opts: GrblHubOptions) {
    this.out = opts.write;
    this.emit = opts.emit;
    this.now = opts.now ?? (() => Date.now());
  }

  private get isConnected(): boolean {
    return this.port !== undefined;
  }

  connected(port: string): void {
    if (this.isConnected) this.disconnected();
    this.port = port;
    this.ready = false;
    this.openedAt = this.now();
    this.buf = '';
    this.queue = [];
    this.inflight = null;
    this.lastStatus = undefined;
    this.lastStatusAt = undefined;
    this.emit({ t: 'conn', connected: true, port });
  }

  disconnected(error?: string): void {
    if (!this.isConnected) return;
    const job = this.abort('error', error ?? 'disconnected');
    const port = this.port!;
    this.port = undefined;
    this.lastStatus = undefined;
    this.buf = '';
    const msg: HubMsg = { t: 'conn', connected: false, port };
    if (error !== undefined) msg.error = error;
    this.emit(msg);
    if (job) this.emit(job);
  }

  rx(chunk: string): void {
    for (const ch of chunk) {
      if (ch === '\n' || ch === '\r') {
        const line = this.buf.trim();
        this.buf = '';
        if (line) this.onLine(line);
        if (!this.isConnected) return;
      } else if (this.buf.length < MAX_LINE) {
        this.buf += ch;
      }
    }
  }

  handle(msg: ClientMsg): void {
    switch (msg.t) {
      case 'send':
        return this.send(msg.lines);
      case 'realtime':
        return this.realtime(msg.cmd);
      case 'job.start':
        return this.startJob(msg.name, msg.gcode, msg.startLine, msg.preamble);
      case 'job.stop':
        return this.stopJob();
      default:
        return;
    }
  }

  tick(): void {
    if (!this.isConnected) return;
    if (!this.writeBytes(new Uint8Array([REALTIME_BYTES.status]))) return;
    if (this.jobDirty) {
      this.jobDirty = false;
      this.emitJob();
    }
    this.pump();
  }

  snapshot(): HubSnapshot {
    const snap: HubSnapshot = { connected: this.isConnected, job: { ...this.job }, rev: 0 };
    if (this.port !== undefined) snap.port = this.port;
    if (this.lastStatus !== undefined) snap.lastStatus = this.lastStatus;
    return snap;
  }

  /* ---------- internals ---------- */

  private rxLine(text: string): void {
    this.emit({ t: 'line', dir: 'rx', text });
  }

  private emitJob(): void {
    this.emit({ t: 'job', job: { ...this.job } });
  }

  /** Writes or disconnects on failure; false when the link dropped. */
  private writeBytes(bytes: Uint8Array): boolean {
    try {
      this.out(bytes);
      return true;
    } catch (e) {
      this.disconnected(`serial write failed: ${e instanceof Error ? e.message : String(e)}`);
      return false;
    }
  }

  /** Ends an active job and drops queued/in-flight lines; returns the job message to emit. */
  private abort(state: JobState, error?: string): HubMsg | undefined {
    this.queue = [];
    this.inflight = null;
    if (!active(this.job.state)) return undefined;
    this.job = { ...this.job, state, endedAt: this.now() };
    if (error !== undefined) this.job.error = error;
    else delete this.job.error;
    this.jobLines = [];
    this.jobDirty = false;
    return { t: 'job', job: { ...this.job } };
  }

  private isReady(): boolean {
    return this.ready || this.now() - this.openedAt > BOOT_GRACE;
  }

  /** Writes the next line when nothing awaits an ack. */
  private pump(): void {
    if (!this.isConnected || this.inflight || !this.isReady()) return;
    let line: string;
    let isJob: boolean;
    if (this.job.state === 'running' && this.jobNext < this.jobLines.length) {
      line = this.jobLines[this.jobNext++]!;
      isJob = true;
    } else if (!active(this.job.state) && this.queue.length) {
      line = this.queue.shift()!;
      isJob = false;
    } else return;
    this.inflight = { line, isJob };
    if (!this.writeBytes(this.enc.encode(`${line}\n`))) return;
    if (!isJob) this.emit({ t: 'line', dir: 'tx', text: line });
  }

  private send(lines: string[]): void {
    if (!this.isConnected) return this.rxLine('error: not connected');
    if (active(this.job.state)) return this.rxLine('error: job running');
    this.queue.push(...lines.map((l) => l.trim()).filter((l) => l !== ''));
    this.pump();
  }

  private realtime(cmd: Realtime): void {
    if (!this.isConnected) return this.rxLine('error: not connected');
    if (!this.writeBytes(new Uint8Array([REALTIME_BYTES[cmd]]))) return;
    let msg: HubMsg | undefined;
    if (cmd === 'hold' && this.job.state === 'running') {
      this.job = { ...this.job, state: 'paused' };
      msg = { t: 'job', job: { ...this.job } };
    } else if (cmd === 'resume' && this.job.state === 'paused') {
      this.job = { ...this.job, state: 'running' };
      msg = { t: 'job', job: { ...this.job } };
    } else if (cmd === 'reset') {
      msg = this.abort('stopped');
    }
    if (msg) this.emit(msg);
    this.pump();
  }

  private startJob(name: string, gcode: string, startLine?: number, preamble?: number): void {
    if (!this.isConnected) return this.rxLine('error: not connected');
    if (active(this.job.state)) return this.rxLine('error: job running');
    const lines = cleanGcode(gcode);
    this.job = { state: lines.length ? 'running' : 'done', name, acked: 0, total: lines.length, startedAt: this.now() };
    if (!lines.length) this.job.endedAt = this.job.startedAt;
    if (count(startLine)) this.job.startLine = startLine;
    if (count(preamble)) this.job.preamble = preamble;
    this.jobLines = lines;
    this.jobNext = 0;
    this.jobDirty = false;
    this.emitJob();
    this.pump();
  }

  private stopJob(): void {
    if (this.isConnected && !this.writeBytes(new Uint8Array([REALTIME_BYTES.reset]))) return;
    const msg = this.abort('stopped');
    if (msg) this.emit(msg);
  }

  private onLine(line: string): void {
    if (line.startsWith('<') && line.endsWith('>')) {
      this.lastStatus = line;
      const now = this.now();
      // GRBL sends the new WCO in one report only (then every 10-30): dropping it freezes WPos.
      if (!line.includes('|WCO:') && this.lastStatusAt !== undefined && now - this.lastStatusAt < STATUS_MIN_GAP) return;
      this.lastStatusAt = now;
      return this.emit({ t: 'status', raw: line });
    }
    if (line === 'ok') {
      if (!active(this.job.state)) this.rxLine(line);
      this.ack(null);
    } else if (line.startsWith('error:')) {
      this.rxLine(line);
      this.ack(line);
    } else if (line.startsWith('ALARM:')) {
      this.rxLine(line);
      const msg = this.abort('error', line);
      if (msg) this.emit(msg);
    } else {
      this.rxLine(line);
      if (line.startsWith('Grbl ')) {
        const wasReady = this.ready;
        this.ready = true;
        if (wasReady || this.now() - this.openedAt > BOOT_GRACE) {
          const msg = this.abort('error', 'GRBL reset');
          if (msg) this.emit(msg);
        }
      }
    }
    this.pump();
  }

  /** Resolves the in-flight line with ok (null) or an error line. */
  private ack(error: string | null): void {
    const sent = this.inflight;
    if (!sent) return;
    this.inflight = null;
    if (!sent.isJob || !active(this.job.state)) return;
    if (error === null) {
      this.job.acked++;
      if (this.job.acked >= this.job.total) {
        this.job.state = 'done';
        this.job.endedAt = this.now();
        this.jobLines = [];
        this.jobDirty = false;
        this.emitJob();
      } else this.jobDirty = true;
    } else {
      const msg = this.abort('error', `${error} at line ${this.job.acked + 1}: ${sent.line}`);
      if (msg) this.emit(msg);
    }
  }
}
