// Byte-level GRBL 1.1 simulator for development: planner of 15 blocks, motion at feed without acceleration, no real timing fidelity.
import type { Axis, Xyz } from './types';

/** A hobby router with homing to + (machine space [−travel, 0]), soft and hard limits on. */
export const SIM_DEFAULT_SETTINGS: Readonly<Record<number, number>> = {
  0: 10, 1: 25, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 10: 1, 11: 0.01, 12: 0.002, 13: 0,
  20: 1, 21: 1, 22: 1, 23: 0, 24: 100, 25: 1000, 26: 250, 27: 2, 30: 24000, 31: 0, 32: 0,
  100: 800, 101: 800, 102: 800, 110: 3000, 111: 3000, 112: 1000,
  120: 200, 121: 200, 122: 100, 130: 300, 131: 300, 132: 80,
};

export type SimFault = 'limit' | 'softLimit' | 'errorNext' | 'probeMiss' | 'powerCycle';

export interface GrblSimOptions {
  settings?: Record<number, number>;
  /** Machine Z (MPos) of the probe plate top. */
  probeZ?: number;
  now?: () => number;
}

type State = 'Idle' | 'Run' | 'Hold' | 'Jog' | 'Alarm' | 'Home';

interface Arc {
  center: { x: number; y: number };
  radius: number;
  start: number;
  sweep: number;
}

interface Block {
  kind: 'move' | 'dwell' | 'pause' | 'home' | 'probe';
  from?: Xyz;
  to: Xyz;
  ms: number;
  feed: number;
  jog?: boolean;
  arc?: Arc;
  /** Probe: machine Z where the tool touches, undefined when it never does. */
  contact?: number;
}

const PLANNER = 15;
const HOME_MS = 2500;
const AXES: readonly Axis[] = ['x', 'y', 'z'];
const G_OK = new Set(['0', '1', '2', '3', '4', '10', '17', '18', '19', '20', '21', '28', '28.1', '30', '30.1', '38.2', '38.3', '38.4', '38.5', '40', '43.1', '49', '53', '54', '55', '56', '57', '58', '59', '61', '80', '90', '91', '91.1', '92', '92.1', '93', '94']);
const M_OK = new Set(['0', '1', '2', '30', '3', '4', '5', '7', '8', '9', '56']);
const zero = (): Xyz => ({ x: 0, y: 0, z: 0 });
const f3 = (n: number) => (Math.abs(n) < 5e-4 ? 0 : n).toFixed(3);
const xyzStr = (p: Xyz) => `${f3(p.x)},${f3(p.y)},${f3(p.z)}`;
const dist = (a: Xyz, b: Xyz) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export class GrblSim {
  /** Bytes GRBL would send back; set by the transport. */
  onData: (text: string) => void = () => {};
  /** Simulated time runs this many times faster than real time. */
  speed = 1;
  readonly settings: Record<number, number>;
  private readonly now: () => number;
  private readonly probeZ: number;
  private state: State = 'Idle';
  private critical = false;
  private failNext = false;
  private probeMiss = false;
  private pins = '';
  private mpos: Xyz = zero();
  private planPos: Xyz = zero();
  private coords: Xyz[] = Array.from({ length: 6 }, zero);
  private g92: Xyz = zero();
  private cs = 0;
  private absolute = true;
  private inches = false;
  private motion = '0';
  private feed = 0;
  private spindleSpeed = 0;
  private spindleOn = false;
  /** Spindle stop override, only set during a hold; the resume restores the spindle. */
  private spindleStopped = false;
  private queue: Block[] = [];
  private started = 0;
  private lastStep = 0;
  private rxBuf = '';
  private inbox: string[] = [];
  /** Line acked only once the planner is empty and idle (probe, $ commands, G10…). */
  private waitSync = false;
  private reports = 0;
  private wcoSent = '';
  private prb: Xyz = zero();
  private prbOk = 0;

  constructor(opts: GrblSimOptions = {}) {
    this.settings = { ...SIM_DEFAULT_SETTINGS, ...opts.settings };
    this.now = opts.now ?? (() => Date.now());
    this.probeZ = opts.probeZ ?? -60;
    this.lastStep = this.now();
  }

  /** Power-up: banner, alarm lock when homing is enabled. */
  boot(): void {
    this.mpos = zero();
    this.state = this.settings[22] === 1 ? 'Alarm' : 'Idle';
    this.restart();
  }

  /** What GRBL does after any reset: planner and buffers flushed, modal state back to defaults, banner. */
  private restart(): void {
    this.queue = [];
    this.inbox = [];
    this.rxBuf = '';
    this.waitSync = false;
    this.critical = false;
    this.spindleOn = false;
    this.spindleStopped = false;
    this.planPos = { ...this.mpos };
    this.resetModal();
    this.out(`\r\nGrbl 1.1h ['$' for help]\r\n`);
    if (this.state === 'Alarm') this.out(`[MSG:'$H'|'$X' to unlock]\r\n`);
  }

  /** Bytes from the host. */
  write(bytes: Uint8Array): void {
    this.step();
    for (const b of bytes) {
      if (b === 0x3f) this.out(this.statusReport() + '\r\n');
      else if (b === 0x21) this.hold();
      else if (b === 0x7e) this.resume();
      else if (b === 0x18) this.softReset();
      else if (b === 0x85) this.jogCancel();
      else if (b === 0x9e) this.toggleSpindleStop();
      else if (b === 0x0a || b === 0x0d) {
        const line = this.rxBuf.trim();
        this.rxBuf = '';
        if (line) {
          this.inbox.push(line);
          this.drain();
        }
      } else if (b >= 0x20 && b < 0x7f) this.rxBuf += String.fromCharCode(b);
    }
    this.drain();
  }

  /** Advances motion to the current time; call often (the transport runs a timer). */
  step(): void {
    const t = this.now();
    const dt = (t - this.lastStep) * this.speed;
    this.lastStep = t;
    if (this.state === 'Hold' || this.state === 'Alarm') return;
    this.advance(dt);
    this.drain();
  }

  fault(kind: SimFault): void {
    switch (kind) {
      case 'limit':
        this.pins = 'X';
        setTimeout(() => (this.pins = ''), 1500);
        return this.alarm(1, true);
      case 'softLimit':
        return this.alarm(2, true);
      case 'errorNext':
        this.failNext = true;
        return;
      case 'probeMiss':
        this.probeMiss = true;
        return;
      case 'powerCycle':
        return this.boot();
    }
  }

  get machineState(): string {
    return this.state;
  }

  /* ---------- realtime ---------- */

  private hold(): void {
    if (this.state === 'Jog') return this.jogCancel();
    if (this.state === 'Run' || (this.state === 'Idle' && this.queue.length)) this.state = 'Hold';
  }

  private toggleSpindleStop(): void {
    if (this.state === 'Hold') this.spindleStopped = !this.spindleStopped;
  }

  private resume(): void {
    if (this.state !== 'Hold') return;
    this.spindleStopped = false;
    const head = this.queue[0];
    if (head?.kind === 'pause') this.queue.shift();
    this.state = this.queue.length ? 'Run' : 'Idle';
    this.started = 0;
    this.drain();
  }

  private jogCancel(): void {
    if (this.state !== 'Jog') return;
    const head = this.queue[0];
    if (head) this.mpos = this.positionIn(head, this.started);
    this.queue = [];
    this.planPos = { ...this.mpos };
    this.state = 'Idle';
  }

  /** Reset during motion loses position (ALARM:3); a finished hold or an idle reset keeps the state. */
  private softReset(): void {
    const moving = this.state === 'Run' || this.state === 'Jog' || this.state === 'Home';
    const head = this.queue[0];
    if (head && moving) this.mpos = this.positionIn(head, this.started);
    if (moving) {
      this.state = 'Alarm';
      this.out('ALARM:3\r\n');
    } else if (this.state !== 'Alarm') this.state = 'Idle';
    this.restart();
  }

  private alarm(code: number, critical: boolean): void {
    const head = this.queue[0];
    if (head && this.state !== 'Hold') this.mpos = this.positionIn(head, this.started);
    this.queue = [];
    this.inbox = [];
    this.waitSync = false;
    this.planPos = { ...this.mpos };
    this.spindleOn = false;
    this.spindleStopped = false;
    this.state = 'Alarm';
    this.critical = critical;
    this.out(`ALARM:${code}\r\n`);
    if (critical) this.out('[MSG:Reset to continue]\r\n');
  }

  /* ---------- motion ---------- */

  private advance(dt: number): void {
    let left = dt;
    while (left > 0 && this.queue.length) {
      const b = this.queue[0]!;
      if (b.kind === 'pause') {
        this.state = 'Hold';
        return;
      }
      if (!b.from) {
        b.from = { ...this.mpos };
        this.started = 0;
        if (b.kind === 'home') this.state = 'Home';
        else this.state = b.jog ? 'Jog' : 'Run';
      }
      const need = b.ms - this.started;
      if (left < need) {
        this.started += left;
        this.mpos = this.positionIn(b, this.started);
        return;
      }
      left -= need;
      this.queue.shift();
      this.started = 0;
      this.mpos = { ...b.to };
      if (b.kind === 'home') this.state = 'Idle';
      if (b.kind === 'probe') {
        if (b.contact === undefined) return this.alarm(5, false);
        this.prb = { ...b.to };
        this.prbOk = 1;
        this.out(`[PRB:${xyzStr(this.prb)}:1]\r\n`);
      }
    }
    if (!this.queue.length && (this.state === 'Run' || this.state === 'Jog')) this.state = 'Idle';
  }

  private positionIn(b: Block, t: number): Xyz {
    const from = b.from ?? this.mpos;
    const k = b.ms > 0 ? Math.min(1, t / b.ms) : 1;
    if (b.kind === 'dwell' || b.kind === 'pause') return { ...from };
    const z = from.z + (b.to.z - from.z) * k;
    if (b.arc) {
      const a = b.arc.start + b.arc.sweep * k;
      return { x: b.arc.center.x + b.arc.radius * Math.cos(a), y: b.arc.center.y + b.arc.radius * Math.sin(a), z };
    }
    return { x: from.x + (b.to.x - from.x) * k, y: from.y + (b.to.y - from.y) * k, z };
  }

  /** Duration of a straight move at `feed` (mm/min), capped by the axis max rates; rapids at the max rates. */
  private moveMs(from: Xyz, to: Xyz, feed: number | null, length = dist(from, to)): number {
    let ms = 0;
    for (const a of AXES) {
      const rate = this.settings[{ x: 110, y: 111, z: 112 }[a]] ?? 1000;
      ms = Math.max(ms, (Math.abs(to[a] - from[a]) / rate) * 60000);
    }
    if (feed !== null && feed > 0) ms = Math.max(ms, (length / feed) * 60000);
    return ms;
  }

  private enqueue(b: Block): void {
    this.queue.push(b);
    this.planPos = { ...b.to };
    if (this.state === 'Idle') this.state = b.jog ? 'Jog' : 'Run';
  }

  /* ---------- line handling ---------- */

  /** Processes received lines while the planner has room; a line waits there, unacked, like GRBL's serial buffer. */
  private drain(): void {
    for (;;) {
      if (this.waitSync) {
        if (this.queue.length || this.state === 'Hold') return;
        this.waitSync = false;
        this.ok();
      }
      const line = this.inbox[0];
      if (line === undefined) return;
      if (this.critical) return;
      if (this.queue.length >= PLANNER) return;
      this.inbox.shift();
      this.execute(line);
    }
  }

  private ok(): void {
    this.out('ok\r\n');
  }

  private err(code: number): void {
    this.out(`error:${code}\r\n`);
  }

  private execute(raw: string): void {
    if (this.failNext) {
      this.failNext = false;
      return this.err(20);
    }
    const line = raw.replace(/\([^)]*\)/g, '').replace(/;.*$/, '').replace(/\s+/g, '').toUpperCase();
    if (line === '') return this.ok();
    if (line.startsWith('$')) return this.dollar(line);
    if (this.state === 'Alarm') return this.err(9);
    this.gcode(line, false);
  }

  private dollar(line: string): void {
    const idle = !this.queue.length && (this.state === 'Idle' || this.state === 'Alarm');
    if (line === '$$') {
      if (!idle) return this.err(8);
      for (const [k, v] of Object.entries(this.settings)) this.out(`$${k}=${Number.isInteger(v) ? v : v.toFixed(3)}\r\n`);
      return this.ok();
    }
    if (line === '$#') {
      ['G54', 'G55', 'G56', 'G57', 'G58', 'G59'].forEach((n, i) => this.out(`[${n}:${xyzStr(this.coords[i]!)}]\r\n`));
      this.out(`[G28:${xyzStr(zero())}]\r\n[G30:${xyzStr(zero())}]\r\n[G92:${xyzStr(this.g92)}]\r\n[TLO:0.000]\r\n[PRB:${xyzStr(this.prb)}:${this.prbOk}]\r\n`);
      return this.ok();
    }
    if (line === '$G') {
      const words = [`G${this.motion}`, `G${54 + this.cs}`, 'G17', this.inches ? 'G20' : 'G21', this.absolute ? 'G90' : 'G91', 'G94', this.spindleOn ? 'M3' : 'M5', 'M9', 'T0'];
      this.out(`[GC:${words.join(' ')} F${this.feed} S${this.spindleSpeed}]\r\n`);
      return this.ok();
    }
    if (line === '$I') {
      this.out('[VER:1.1h.20190825:SIM]\r\n[OPT:V,15,128]\r\n');
      return this.ok();
    }
    if (line === '$X') {
      if (this.state === 'Alarm') {
        this.state = 'Idle';
        this.out('[MSG:Caution: Unlocked]\r\n');
      }
      return this.ok();
    }
    if (line === '$H') {
      if (this.settings[22] !== 1) return this.err(5);
      if (!idle) return this.err(8);
      const at = (bit: number, n: number) => {
        const travel = this.settings[n] ?? 200;
        const pull = this.settings[27] ?? 1;
        return (this.settings[23] ?? 0) & bit ? -Math.abs(travel) + pull : -pull;
      };
      const to = { x: at(1, 130), y: at(2, 131), z: at(4, 132) };
      // Real time, not scaled: the app must see at least one Home report.
      this.queue.push({ kind: 'home', to, ms: HOME_MS * this.speed, feed: 0 });
      this.planPos = { ...to };
      this.state = 'Home';
      this.waitSync = true;
      return;
    }
    if (line.startsWith('$J=')) return this.jog(line.slice(3));
    const set = /^\$(\d+)=(-?[\d.]+)$/.exec(line);
    if (set) {
      if (!idle) return this.err(8);
      this.settings[Number(set[1])] = Number(set[2]);
      return this.ok();
    }
    if (line === '$C' || line === '$SLP' || line === '$RST=*' || line === '$RST=#' || line === '$RST=$') return this.ok();
    this.err(3);
  }

  private jog(body: string): void {
    if (this.state !== 'Idle' && this.state !== 'Jog') return this.err(this.state === 'Alarm' ? 9 : 8);
    if (!/F/.test(body)) return this.err(22);
    this.gcode(body, true);
  }

  private wco(): Xyz {
    const c = this.coords[this.cs]!;
    return { x: c.x + this.g92.x, y: c.y + this.g92.y, z: c.z + this.g92.z };
  }

  private gcode(line: string, jog: boolean): void {
    const words = [...line.matchAll(/([A-Z])([-+]?\d*\.?\d+)/g)].map((m) => ({ l: m[1]!, v: m[2]! }));
    if (words.length === 0 || words.map((w) => `${w.l}${w.v}`).join('') !== line) return this.err(1);
    const val: Partial<Record<string, number>> = {};
    let motion: string | undefined;
    let nonModal: string | undefined;
    let absolute = this.absolute;
    let inches = this.inches;
    let machine = false;
    const ms: string[] = [];
    for (const { l, v } of words) {
      if (l === 'G') {
        const g = String(Number(v));
        if (!G_OK.has(g)) return this.err(20);
        if (['0', '1', '2', '3', '38.2', '38.3', '38.4', '38.5', '80'].includes(g)) motion = g;
        else if (g === '90') absolute = true;
        else if (g === '91') absolute = false;
        else if (g === '20') inches = true;
        else if (g === '21') inches = false;
        else if (g === '53') machine = true;
        else if (['4', '10', '28', '30', '92', '92.1'].includes(g)) nonModal = g;
        else if (Number(g) >= 54 && Number(g) <= 59) this.cs = Number(g) - 54;
      } else if (l === 'M') {
        const m = String(Number(v));
        if (!M_OK.has(m)) return this.err(20);
        ms.push(m);
      } else {
        if (val[l] !== undefined) return this.err(25);
        val[l] = Number(v);
      }
    }
    if (jog && (nonModal || ms.length || (motion && motion !== '0' && motion !== '1'))) return this.err(16);
    if (!jog) {
      this.absolute = absolute;
      this.inches = inches;
    }
    const unit = inches ? 25.4 : 1;
    if (val.F !== undefined && !jog) this.feed = val.F * unit;
    if (val.S !== undefined) this.spindleSpeed = val.S;
    for (const m of ms) {
      if (m === '3' || m === '4') this.spindleOn = true;
      else if (m === '5' || m === '2' || m === '30') this.spindleOn = false;
    }

    const has = AXES.some((a) => val[a.toUpperCase()] !== undefined);
    const target = (base: Xyz): Xyz => {
      const out = { ...base };
      const w = this.wco();
      for (const a of AXES) {
        const v = val[a.toUpperCase()];
        if (v === undefined) continue;
        const mm = v * unit;
        out[a] = machine ? mm : absolute ? mm + w[a] : base[a] + mm;
      }
      return out;
    };

    if (nonModal === '10') {
      const p = val.P ?? 0;
      const idx = p === 0 ? this.cs : p - 1;
      if (idx < 0 || idx > 5) return this.err(29);
      const c = this.coords[idx]!;
      for (const a of AXES) {
        const v = val[a.toUpperCase()];
        if (v === undefined) continue;
        if (val.L === 20) c[a] = this.planPos[a] - v * unit - this.g92[a];
        else c[a] = v * unit;
      }
      return this.sync();
    }
    if (nonModal === '92') {
      const c = this.coords[this.cs]!;
      for (const a of AXES) {
        const v = val[a.toUpperCase()];
        if (v !== undefined) this.g92[a] = this.planPos[a] - c[a] - v * unit;
      }
      return this.ok();
    }
    if (nonModal === '92.1') {
      this.g92 = zero();
      return this.ok();
    }
    if (nonModal === '4') {
      this.enqueue({ kind: 'dwell', to: { ...this.planPos }, ms: (val.P ?? 0) * 1000, feed: 0 });
      return this.sync();
    }
    if (nonModal === '28' || nonModal === '30') {
      if (has) this.enqueue({ kind: 'move', to: target(this.planPos), ms: this.moveMs(this.planPos, target(this.planPos), null), feed: 0 });
      this.enqueue({ kind: 'move', to: zero(), ms: this.moveMs(this.planPos, zero(), null), feed: 0 });
      return this.ok();
    }

    if (motion && !jog) this.motion = motion;
    const mode = jog ? (motion ?? '1') : motion ?? this.motion;
    if (has && mode !== '80') {
      const from = this.planPos;
      const to = target(from);
      if (this.softLimited(to)) {
        if (jog) return this.err(15);
        return this.alarm(2, true);
      }
      const feed = jog ? (val.F ?? 0) * unit : this.feed;
      if (mode === '0') this.enqueue({ kind: 'move', to, ms: this.moveMs(from, to, null), feed: 0, jog });
      else if (mode === '1') {
        if (feed <= 0) return this.err(22);
        this.enqueue({ kind: 'move', to, ms: this.moveMs(from, to, feed), feed, jog });
      } else if (mode === '2' || mode === '3') {
        if (feed <= 0) return this.err(22);
        const arc = this.arc(from, to, mode === '2', val, unit);
        if (!arc) return this.err(33);
        const length = Math.hypot(Math.abs(arc.sweep) * arc.radius, to.z - from.z);
        this.enqueue({ kind: 'move', to, ms: this.moveMs(from, to, feed, length), feed, arc });
      } else if (mode.startsWith('38')) {
        if (feed <= 0) return this.err(22);
        if (from.z <= this.probeZ) return this.alarm(4, false);
        const touches = !this.probeMiss && to.z <= this.probeZ;
        this.probeMiss = false;
        const end = touches ? { ...to, z: this.probeZ } : to;
        const b: Block = { kind: 'probe', to: end, ms: this.moveMs(from, end, feed), feed };
        if (touches) b.contact = this.probeZ;
        this.enqueue(b);
        return this.sync();
      }
    }
    if (ms.includes('0') || ms.includes('1')) this.enqueue({ kind: 'pause', to: { ...this.planPos }, ms: 0, feed: 0 });
    if (ms.includes('2') || ms.includes('30')) this.resetModal();
    this.ok();
  }

  private resetModal(): void {
    this.absolute = true;
    this.motion = '1';
    this.cs = 0;
    this.spindleOn = false;
    this.spindleStopped = false;
  }

  /** Acks once everything planned has run. */
  private sync(): void {
    if (!this.queue.length) return this.ok();
    this.waitSync = true;
  }

  private softLimited(to: Xyz): boolean {
    if (this.settings[20] !== 1) return false;
    return AXES.some((a, i) => {
      const travel = Math.abs(this.settings[130 + i] ?? 0);
      return to[a] > 1e-6 || to[a] < -travel - 1e-6;
    });
  }

  private arc(from: Xyz, to: Xyz, cw: boolean, val: Partial<Record<string, number>>, unit: number): Arc | null {
    let cx: number;
    let cy: number;
    if (val.R !== undefined) {
      const r = val.R * unit;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const d = Math.hypot(dx, dy);
      if (d === 0 || d > 2 * Math.abs(r) + 1e-6) return null;
      const h = Math.sqrt(Math.max(0, r * r - (d / 2) ** 2));
      const sign = (cw ? -1 : 1) * (r < 0 ? -1 : 1);
      cx = from.x + dx / 2 - (sign * h * dy) / d;
      cy = from.y + dy / 2 + (sign * h * dx) / d;
    } else {
      if (val.I === undefined && val.J === undefined) return null;
      cx = from.x + (val.I ?? 0) * unit;
      cy = from.y + (val.J ?? 0) * unit;
    }
    const radius = Math.hypot(from.x - cx, from.y - cy);
    const start = Math.atan2(from.y - cy, from.x - cx);
    const end = Math.atan2(to.y - cy, to.x - cx);
    let sweep = end - start;
    if (cw && sweep >= -1e-9) sweep -= 2 * Math.PI;
    if (!cw && sweep <= 1e-9) sweep += 2 * Math.PI;
    return { center: { x: cx, y: cy }, radius, start, sweep };
  }

  /* ---------- reports ---------- */

  private statusReport(): string {
    const head = this.state === 'Hold' ? 'Hold:0' : this.state;
    const b = this.queue[0];
    const moving = b?.from && (this.state === 'Run' || this.state === 'Jog');
    const feed = moving && b ? (b.feed || (b.ms > 0 ? (dist(b.from!, b.to) / b.ms) * 60000 : 0)) : 0;
    let s = `<${head}|MPos:${xyzStr(this.mpos)}|FS:${Math.round(feed)},${this.spindleOn && !this.spindleStopped ? this.spindleSpeed : 0}`;
    if (this.pins) s += `|Pn:${this.pins}`;
    const w = xyzStr(this.wco());
    if (w !== this.wcoSent || this.reports++ % 10 === 0) {
      this.wcoSent = w;
      s += `|WCO:${w}`;
    }
    return `${s}>`;
  }

  private out(text: string): void {
    this.onData(text);
  }
}
