import { describe, expect, it } from 'vitest';
import { parseDxf, signedArea, writeDxf } from '../src';

describe('writeDxf', () => {
  it('round-trips polylines and circles through parseDxf, in mm', () => {
    const text = writeDxf([
      { name: 'BRUT', color: 7, contours: [[{ x: -10, y: -5 }, { x: 90, y: -5 }, { x: 90, y: 45 }, { x: -10, y: 45 }]] },
      { name: 'VIS', color: 5, circles: [{ c: { x: 20, y: 20 }, d: 10 }], lines: [[{ x: 0, y: 0 }, { x: 5, y: 0 }]], texts: [{ at: { x: 0, y: 0 }, height: 3, text: 'Pièce #1 R90' }] },
    ]);
    const r = parseDxf(text);
    expect(r.units).toEqual({ code: 4, scale: 1, known: true });
    expect(r.contours).toHaveLength(2);
    expect(Math.abs(signedArea(r.contours[0]!))).toBeCloseTo(5000, 6);
    expect(r.bbox).toEqual({ minX: -10, minY: -5, maxX: 90, maxY: 45 });
    expect(text).toContain('Pi?ce #1 R90');
    expect(text).not.toContain('-0\n');
  });
});
