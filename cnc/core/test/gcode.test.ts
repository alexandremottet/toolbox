import { describe, expect, it } from 'vitest';
import { analyzeGcode, segmentsDone } from '../src';

const fusion = `(jefe)
(T14 D=4 CR=0 - ZMIN=-18 - fraise deux tailles)
G90 G94
G17
G21
T14
S10000 M3
G54
G0 X10 Y0
Z5
G1 Z-1 F300
X20
G3 X10 Y0 I-5 J0
G0 Z5
M5
M30
`;

describe('analyzeGcode', () => {
  it('reads a Fusion GRBL file: tools, lines, path, bounds, no issue', () => {
    const a = analyzeGcode(fusion);
    expect(a.lineCount).toBe(14);
    expect(a.tools).toEqual([{ number: 14, diameter: 4, label: 'CR=0 - ZMIN=-18 - fraise deux tailles' }]);
    expect(a.issues).toEqual([]);
    expect(a.noCode).toBe(false);
    expect(a.cutBounds!.min.z).toBe(-1);
    expect(a.cutBounds!.max.x).toBeCloseTo(20, 6);
    // semicircle above y = 0: reaches y = 5
    expect(a.cutBounds!.max.y).toBeCloseTo(5, 2);
    expect(a.seconds).toBeGreaterThan(0);
  });

  it('first move only sets the position', () => {
    const a = analyzeGcode('G0 X10 Y10\nG1 X20 F100\n');
    expect(a.path.count).toBe(1);
    expect([...a.path.seg]).toEqual([10, 10, 0, 20, 10, 0]);
    expect(a.path.line[0]).toBe(1);
  });

  it('helical arc in G19 keeps its end point', () => {
    const a = analyzeGcode('G0 X0 Y0 Z0\nG19 G2 Y10 Z0 J5 K0 F100\n');
    const last = a.path.count - 1;
    expect(a.path.seg[last * 6 + 4]).toBeCloseTo(10, 5);
    expect(a.path.seg[last * 6 + 5]).toBeCloseTo(0, 5);
    expect(a.cutBounds!.max.z).toBeCloseTo(5, 2);
  });

  it('flags origin changes, unsupported codes and tool changes without pause', () => {
    const a = analyzeGcode('G10 L2 P1 X0 Y0\nG92 X0\nG55\nG28\nM6 T2\nT1\nG0 X1\nT2\nG0 X2\nG81 X0 Y0 Z-1 R1\n');
    const msg = a.issues.map((i) => `${i.level}:${i.message}`).join('\n');
    expect(msg).toContain('danger:G10');
    expect(msg).toContain('danger:G92');
    expect(msg).toContain('danger:G55');
    expect(msg).toContain('warning:G28');
    expect(msg).toContain('M6');
    expect(msg).toContain('Changement d’outil T1 → T2 sans pause');
    expect(msg).toContain('G81 non géré');
    expect(a.issues[0]!.level).toBe('danger');
  });

  it('a tool change after M0 is fine', () => {
    expect(analyzeGcode('T1\nG0 X1\nM0\nT2\nG0 X2\n').issues).toEqual([]);
  });

  it('setup sheet without code', () => {
    const a = analyzeGcode('(x)\n(T2 D=3.175 CR=0 - fraise)\n(***THIS FILE DOES NOT CONTAIN NC CODE***)\n');
    expect(a.noCode).toBe(true);
    expect(a.lineCount).toBe(0);
    expect(a.issues[0]!.message).toContain('ne contient pas de G-code');
    expect(a.tools[0]!.diameter).toBe(3.175);
  });

  it('inches and relative moves', () => {
    const a = analyzeGcode('G20 G91\nG0 X0\nG1 X1 F10\n');
    expect(a.path.seg[3]).toBeCloseTo(25.4, 6);
    expect(a.issues.some((i) => i.message.includes('pouces'))).toBe(true);
  });

  it('segmentsDone maps acked lines to segments', () => {
    const a = analyzeGcode(fusion);
    expect(segmentsDone(a.path, 0)).toBe(0);
    expect(segmentsDone(a.path, a.lineCount)).toBe(a.path.count);
    const mid = segmentsDone(a.path, 11);
    expect(a.path.line[mid - 1]).toBeLessThan(11);
  });
});
