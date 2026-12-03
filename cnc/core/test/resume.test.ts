import { describe, expect, it } from 'vitest';
import { GrblHub, GrblSim, analyzeGcode, cleanGcode, jobProgramLine, modalStateAt, parseStatus, resumeFrom, segmentsDone, snapSegment, type HubMsg } from '../src';

const prog = `(T3 D=6)
G90 G94 G17
G21
G55
T3
S12000 M3
M8
G0 X10 Y5
Z5
G1 Z-1 F300
X20
Y15 F500
G2 X25 Y20 I5 J0
X30 Y15 I0 J-5
G0 Z5
M5
M30`;
const lines = cleanGcode(prog);
const at = (text: string) => lines.indexOf(text);

describe('modalStateAt', () => {
  it('rebuilds units, WCS, feed, spindle, coolant, tool and position', () => {
    const { state } = modalStateAt(lines, at('Y15 F500'));
    expect(state).toMatchObject({ units: 21, distance: 90, plane: 17, wcs: 55, feedMode: 94, motion: 1, feed: 300, speed: 12000, spindle: 3, flood: true, mist: false, tool: 3 });
    expect(state.pos).toEqual({ x: 20, y: 5, z: -1 });
  });

  it('tracks inches, G91 and M5', () => {
    const { state } = modalStateAt(cleanGcode('G20 G90\nG0 X1 Y1 Z1\nG91\nG1 X0.5 F10\nM5'), 5);
    expect(state).toMatchObject({ units: 20, distance: 91, spindle: 5, feed: 10 });
    expect(state.pos).toEqual({ x: 1.5, y: 1, z: 1 });
  });

  it('forgets an axis after G53 and everything after G28', () => {
    expect(modalStateAt(cleanGcode('G0 X1 Y2 Z3\nG53 G0 Z-1'), 2).state.pos).toEqual({ x: 1, y: 2, z: undefined });
    expect(modalStateAt(cleanGcode('G0 X1 Y2 Z3\nG28'), 2).state.pos).toEqual({});
  });
});

describe('resumeFrom', () => {
  it('writes the preamble: clearance, modal state, XY, spindle, dwell, plunge, feed', () => {
    const plan = resumeFrom(prog, at('Y15 F500'));
    expect(plan.error).toBeUndefined();
    expect(plan.preamble).toEqual(['G21 G90', 'G53 G0 Z-1', 'G21 G17 G55 G90 G94', 'G0 X20 Y5', 'S12000 M3', 'G4 P4', 'M8', 'G0 Z1', 'G1 Z-1 F100', 'F300']);
    expect(plan.lines[0]).toBe('Y15 F500');
    expect(plan.gcode.split('\n')).toEqual([...plan.preamble, ...lines.slice(at('Y15 F500'))]);
    expect(plan.tool).toBe(3);
    expect(plan.warnings.map((w) => w.message)).toContain('Outil attendu dans la broche : T3.');
  });

  it('takes a work clearance, the plunge feed and the dwell from the options', () => {
    const plan = resumeFrom(prog, at('X20'), { safeZ: 10, plungeFeed: 50, dwell: 2 });
    expect(plan.preamble).toEqual(['G21 G17 G55 G90 G94', 'G0 Z10', 'G0 X10 Y5', 'S12000 M3', 'G4 P2', 'M8', 'G0 Z1', 'G1 Z-1 F50', 'F300']);
  });

  it('writes the arc code on a resumed arc line', () => {
    const plan = resumeFrom(prog, at('X30 Y15 I0 J-5'));
    expect(plan.lines[0]).toBe('G2 X30 Y15 I0 J-5');
    expect(plan.preamble).toContain('G1 Z-1 F100');
    expect(plan.warnings.some((w) => w.message.includes('arcs (G2)'))).toBe(true);
  });

  it('works in inches', () => {
    const plan = resumeFrom('G20 G90\nG0 X1 Y1\nG1 Z-0.1 F20\nX2', 3);
    expect(plan.preamble).toEqual(['G21 G90', 'G53 G0 Z-1', 'G20 G17 G54 G90 G94', 'G0 X1 Y1', 'G0 Z-0.0213', 'G1 Z-0.1 F3.937', 'F20']);
  });

  it('refuses G91 and an unknown XY', () => {
    expect(resumeFrom('G90\nG0 X1 Y1\nG91\nG1 X1 F100\nX1', 4).error).toMatch(/G91/);
    expect(resumeFrom('G90\nG0 Z5\nG1 Z1 F100', 2).error).toMatch(/X Y inconnue/);
    expect(resumeFrom('G90\nG0 Z5\nG1 Z1 F100', 2).gcode).toBe('');
  });

  it('warns about a tool change before and a spindle not yet started', () => {
    const tc = resumeFrom('T1\nG0 X0 Y0 Z1\nM0\nT2\nS9000 M3\nG1 Z-1 F100\nX5', 6);
    expect(tc.tool).toBe(2);
    expect(tc.warnings.map((w) => w.message)).toContain('Outil attendu dans la broche : T2 (le programme a changé d’outil avant : T1 → T2).');
    const cold = resumeFrom('G0 X0 Y0 Z1\nG1 Z-1 F100\nM3 S1000\nX5', 2);
    expect(cold.preamble.some((l) => l.includes('M3'))).toBe(false);
    expect(cold.warnings.some((w) => w.message.includes('broche n’est pas allumée'))).toBe(true);
  });

  it('runs the whole file unchanged from line 0', () => {
    const plan = resumeFrom(prog, 0);
    expect(plan.preamble).toEqual([]);
    expect(plan.gcode.split('\n')).toEqual(lines);
  });
});

describe('timeline', () => {
  it('snaps to line starts so an arc is resumed whole, steps one move with the arrows', () => {
    const a = analyzeGcode(prog);
    const path = a.path;
    const arc = at('G2 X25 Y20 I5 J0');
    const first = segmentsDone(path, arc);
    const after = segmentsDone(path, arc + 1);
    expect(after - first).toBeGreaterThan(2);
    expect(snapSegment(path, first + 2)).toBe(first);
    expect(snapSegment(path, first + 2, 1)).toBe(after);
    expect(snapSegment(path, after, -1)).toBe(first);
    expect(snapSegment(path, 0, -1)).toBe(0);
    expect(snapSegment(path, path.count, 1)).toBe(path.count);
    expect(path.line[snapSegment(path, path.count, -1)]).toBe(at('G0 Z5'));
  });

  it('times each segment and marks tool changes and pauses', () => {
    const a = analyzeGcode('G21 G90\nT1\nG0 X0 Y0 Z1\nG1 X10 F600\nM0\nT2\nG1 X20');
    expect(Array.from(a.path.time)).toEqual([1, 2]);
    expect(a.seconds).toBe(2);
    expect(a.marks).toEqual([
      { line: 1, kind: 'tool', label: 'T1' },
      { line: 4, kind: 'pause', label: 'M0' },
      { line: 5, kind: 'tool', label: 'T2' },
    ]);
  });
});

describe('jobProgramLine', () => {
  it('maps the acked lines of a resumed job back to the program', () => {
    expect(jobProgramLine({ acked: 5 })).toBe(5);
    expect(jobProgramLine({ acked: 3, startLine: 10, preamble: 8 })).toBe(10);
    expect(jobProgramLine({ acked: 12, startLine: 10, preamble: 8 })).toBe(14);
    const path = analyzeGcode(prog).path;
    const start = at('Y15 F500');
    expect(segmentsDone(path, jobProgramLine({ acked: 0, startLine: start, preamble: 10 }))).toBe(segmentsDone(path, start));
  });
});

describe('resumed job on GrblSim', () => {
  it('streams preamble and rest to done, ending where the full program ends', () => {
    let t = 0;
    const now = () => t;
    const sim = new GrblSim({ now, settings: { 22: 0, 20: 0 } });
    const msgs: HubMsg[] = [];
    const hub = new GrblHub({ now, write: (b) => sim.write(b), emit: (m) => msgs.push(m) });
    sim.onData = (text) => hub.rx(text);
    hub.connected('sim');
    sim.boot();
    const advance = (ms: number) => {
      for (let i = 0; i < ms / 20; i++) {
        t += 20;
        sim.step();
        hub.tick();
      }
    };
    hub.handle({ t: 'send', lines: ['G10 L2 P2 X-100 Y-100 Z-50'] });
    advance(100);
    const plan = resumeFrom(prog, at('Y15 F500'), { dwell: 0.1 });
    hub.handle({ t: 'job.start', name: 'r', gcode: plan.gcode, startLine: plan.startLine, preamble: plan.preamble.length });
    advance(120000);
    const job = [...msgs].reverse().find((m): m is Extract<HubMsg, { t: 'job' }> => m.t === 'job')!.job;
    expect(job).toMatchObject({ state: 'done', startLine: plan.startLine, preamble: plan.preamble.length });
    expect(jobProgramLine(job)).toBe(lines.length);
    let raw = '';
    sim.onData = (text) => (raw += text);
    sim.write(new TextEncoder().encode('?'));
    const st = parseStatus(raw)!;
    expect(st.mpos).toEqual({ x: -70, y: -85, z: -45 });
  });
});
