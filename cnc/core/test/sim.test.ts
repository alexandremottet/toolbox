import { describe, expect, it } from 'vitest';
import { GrblHub, GrblSim, parseStatus, type HubMsg, type Xyz } from '../src';

function rig(settings?: Record<number, number>) {
  let t = 0;
  const now = () => t;
  const sim = new GrblSim({ now, ...(settings ? { settings } : {}) });
  const msgs: HubMsg[] = [];
  const hub = new GrblHub({ now, write: (b) => sim.write(b), emit: (m) => msgs.push(m) });
  let wco: Xyz | undefined;
  sim.onData = (text) => {
    const m = /WCO:([^|>]+)/.exec(text);
    if (m) wco = parseStatus(`<Idle|MPos:0,0,0|WCO:${m[1]}>`)!.wco;
    hub.rx(text);
  };
  hub.connected('sim');
  sim.boot();
  const enc = new TextEncoder();
  const advance = (ms: number) => {
    for (let i = 0; i < ms / 20; i++) {
      t += 20;
      sim.step();
      hub.tick();
    }
  };
  const status = () => {
    let raw = '';
    const keep = sim.onData;
    sim.onData = (text) => (raw += text);
    sim.write(enc.encode('?'));
    sim.onData = keep;
    const st = parseStatus(raw, wco)!;
    wco = st.wco;
    return st;
  };
  const rx = () => msgs.flatMap((m) => (m.t === 'line' && m.dir === 'rx' ? [m.text] : []));
  const job = () => [...msgs].reverse().find((m): m is Extract<HubMsg, { t: 'job' }> => m.t === 'job')?.job;
  return { sim, hub, msgs, advance, status, rx, job, send: (lines: string[]) => hub.handle({ t: 'send', lines }) };
}

describe('GrblSim', () => {
  it('stops the spindle during a hold with 0x9E, the resume restores it', () => {
    const r = rig();
    r.send(['$X', 'M3 S10000', 'G1 X-50 F100']);
    r.advance(200);
    expect(r.status().spindle).toBe(10000);
    r.sim.write(new Uint8Array([0x21]));
    r.sim.write(new Uint8Array([0x9e]));
    expect(r.status()).toMatchObject({ state: 'Hold', spindle: 0 });
    r.sim.write(new Uint8Array([0x7e]));
    expect(r.status().spindle).toBe(10000);
  });

  it('boots locked when homing is on, unlocks with $X', () => {
    const r = rig();
    expect(r.status()?.state).toBe('Alarm');
    r.send(['G0 X-10']);
    expect(r.rx()).toContain('error:9');
    r.send(['$X']);
    expect(r.status()?.state).toBe('Idle');
  });

  it('dumps settings with $$', () => {
    const r = rig();
    r.send(['$$']);
    expect(r.rx()).toContain('$22=1');
    expect(r.rx()).toContain('$130=300');
    expect(r.rx().at(-1)).toBe('ok');
  });

  it('homes to the pull-off from the + switches and reports Home meanwhile', () => {
    const r = rig();
    r.send(['$H']);
    r.advance(100);
    expect(r.status()?.state).toBe('Home');
    r.advance(3000);
    const st = r.status()!;
    expect(st.state).toBe('Idle');
    expect(st.mpos).toEqual({ x: -2, y: -2, z: -2 });
  });

  it('moves at feed, applies the work offset and streams a job to done', () => {
    const r = rig({ 22: 0, 20: 0 });
    r.send(['G10 L2 P1 X-100 Y-100 Z-50']);
    r.hub.handle({ t: 'job.start', name: 'j', gcode: 'G90 G21\nG1 X10 F600\nG1 Y10\n' });
    r.advance(500);
    const mid = r.status()!;
    expect(mid.state).toBe('Run');
    // From MPos 0 (WPos 100) toward WPos 10 at 600 mm/min: 5 mm in 500 ms.
    expect(mid.wpos.x).toBeCloseTo(95, 0);
    r.advance(20000);
    expect(r.job()?.state).toBe('done');
    const end = r.status()!;
    expect(end.mpos).toEqual({ x: -90, y: -90, z: 0 });
    expect(end.wpos).toEqual({ x: 10, y: 10, z: 50 });
  });

  it('follows an arc', () => {
    const r = rig({ 22: 0, 20: 0 });
    r.send(['G1 X-20 F6000', 'G2 X-10 Y10 I10 J0 F6000']);
    r.advance(5000);
    expect(r.status()?.mpos.x).toBeCloseTo(-10);
    expect(r.status()?.mpos.y).toBeCloseTo(10);
  });

  it('refuses codes GRBL does not know', () => {
    const r = rig({ 22: 0 });
    r.send(['M6 T1']);
    r.send(['G81 X1 Y1 Z-1 R1 F100']);
    expect(r.rx().filter((l) => l === 'error:20')).toHaveLength(2);
  });

  it('rejects a jog past the soft limits', () => {
    const r = rig();
    r.send(['$X', '$J=G91 G21 X10 F1000']);
    expect(r.rx()).toContain('error:15');
  });

  it('holds on M0 and resumes', () => {
    const r = rig({ 22: 0, 20: 0 });
    r.hub.handle({ t: 'job.start', name: 'j', gcode: 'M0\nG0 X5\n' });
    r.advance(200);
    expect(r.status()?.state).toBe('Hold');
    r.hub.handle({ t: 'realtime', cmd: 'resume' });
    r.advance(500);
    expect(r.job()?.state).toBe('done');
  });

  it('a hard limit ignores lines until a soft reset', () => {
    const r = rig({ 22: 0 });
    r.sim.fault('limit');
    expect(r.rx()).toContain('ALARM:1');
    r.send(['$X']);
    expect(r.rx()).not.toContain('[MSG:Caution: Unlocked]');
    r.hub.handle({ t: 'realtime', cmd: 'reset' });
    r.advance(100);
    expect(r.rx().filter((l) => l.startsWith('Grbl ')).length).toBe(2);
    r.send(['$X']);
    expect(r.status()?.state).toBe('Idle');
  });

  it('reset during a move gives ALARM:3', () => {
    const r = rig({ 22: 0, 20: 0 });
    r.send(['G1 X-100 F100']);
    r.advance(200);
    r.hub.handle({ t: 'realtime', cmd: 'reset' });
    expect(r.rx()).toContain('ALARM:3');
    expect(r.status()?.state).toBe('Alarm');
  });

  it('probes down to the plate, or alarms when it misses', () => {
    const r = rig({ 22: 0, 20: 0 });
    r.send(['G91', 'G38.2 Z-100 F6000']);
    r.advance(4000);
    expect(r.rx().some((l) => l.startsWith('[PRB:') && l.endsWith(':1]'))).toBe(true);
    expect(r.status()?.mpos.z).toBe(-60);
    r.send(['G0 Z30']);
    r.sim.fault('probeMiss');
    r.send(['G38.2 Z-20 F6000']);
    r.advance(4000);
    expect(r.rx()).toContain('ALARM:5');
  });
});
