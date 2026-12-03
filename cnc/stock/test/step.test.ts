import { describe, expect, it } from 'vitest';
import { type Contour, type Mesh, extrude, holeContours, mergeMeshes, offsetContour, plateFromMesh, signedArea } from '../src';

const sq = (x0: number, y0: number, x1: number, y1: number): Contour => [
  { x: x0, y: y0 },
  { x: x1, y: y0 },
  { x: x1, y: y1 },
  { x: x0, y: y1 },
];

/** Plate 250 x 180 x 4: Ø10 through hole, Ø5 counterbored Ø12 hole, 20 x 20 square hole filled 1 mm deep (blind pocket). */
function plate(): Mesh {
  const outline = sq(0, 0, 250, 180);
  const body = extrude({ outline, holes: [{ x: 50, y: 50, d: 10 }, { x: 200, y: 50, d: 5, counterbore: { d: 12, depth: 2 } }], cutouts: [sq(100, 100, 120, 120)] }, 4);
  const floor = extrude({ outline: sq(100, 100, 120, 120), holes: [] }, 1);
  return mergeMeshes([body, floor]);
}

describe('plateFromMesh', () => {
  it('outline and through holes only, along Z', () => {
    const p = plateFromMesh(plate())!;
    expect(p.axis).toBe('z');
    expect(p.thickness).toBeCloseTo(4, 9);
    expect(signedArea(p.outline)).toBeCloseTo(250 * 180, 6);
    expect(p.holes).toHaveLength(2);
    const areas = p.holes.map((h) => -signedArea(h)).sort((a, b) => a - b);
    const poly = (r: number): number => (48 / 2) * r * r * Math.sin((2 * Math.PI) / 48);
    expect(areas[0]).toBeCloseTo(poly(2.5), 6);
    expect(areas[1]).toBeCloseTo(poly(5), 6);
    expect(p.contours).toHaveLength(3);
    expect(holeContours(p.contours)).toHaveLength(2);
  });

  it('detects a plate standing on its edge (thin along X)', () => {
    const m = plate();
    const positions = m.positions.map((_, k) => m.positions[k - (k % 3) + [2, 0, 1][k % 3]!]!);
    const p = plateFromMesh({ positions, indices: m.indices })!;
    expect(p.axis).toBe('x');
    expect(Math.abs(signedArea(p.outline))).toBeCloseTo(250 * 180, 6);
    expect(p.holes).toHaveLength(2);
  });

  it('null for an empty mesh', () => {
    expect(plateFromMesh({ positions: [], indices: [] })).toBeNull();
  });
});

describe('offsetContour', () => {
  it('grows a square by d with round corners', () => {
    const o = offsetContour(sq(0, 0, 10, 10), 1);
    const a = signedArea(o);
    expect(a).toBeGreaterThan(142.9);
    expect(a).toBeLessThanOrEqual(100 + 40 + Math.PI + 1e-9);
  });
});
