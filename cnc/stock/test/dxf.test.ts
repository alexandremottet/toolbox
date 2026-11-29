import { describe, expect, it } from 'vitest';
import { parseDxf, partFromContours, rectanglePart, signedArea } from '../src';

const doc = (entities: string[], insunits?: number): string =>
  [
    ...(insunits === undefined ? [] : ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', String(insunits), '0', 'ENDSEC']),
    '0',
    'SECTION',
    '2',
    'ENTITIES',
    ...entities,
    '0',
    'ENDSEC',
    '0',
    'EOF',
  ].join('\n');
const line = (x1: number, y1: number, x2: number, y2: number): string => `0\nLINE\n8\n0\n10\n${x1}\n20\n${y1}\n11\n${x2}\n21\n${y2}`;

describe('parseDxf', () => {
  it('joins shuffled, reversed LINEs into one contour', () => {
    const r = parseDxf(doc([line(0, 0, 100, 0), line(0, 50, 100, 50), line(100, 0, 100, 50), line(0, 0, 0, 50)]));
    expect(r.contours).toHaveLength(1);
    expect(r.open).toHaveLength(0);
    expect(Math.abs(signedArea(r.contours[0]!))).toBeCloseTo(5000, 6);
    expect(r.bbox).toEqual({ minX: 0, minY: 0, maxX: 100, maxY: 50 });
    expect(r.units).toEqual({ code: 0, scale: 1, known: false });
  });

  it('bulges extend the bbox past the vertices', () => {
    const lw = '0\nLWPOLYLINE\n90\n4\n70\n1\n10\n0\n20\n0\n10\n100\n20\n0\n42\n1\n10\n100\n20\n50\n10\n0\n20\n50';
    const r = parseDxf(doc([lw], 4));
    expect(r.contours).toHaveLength(1);
    expect(r.bbox.maxX).toBeCloseTo(125, 1);
    expect(Math.abs(signedArea(r.contours[0]!))).toBeCloseTo(5000 + (Math.PI * 25 * 25) / 2, -1);
  });

  it('converts inch and cm', () => {
    const inch = parseDxf(doc(['0\nCIRCLE\n10\n0\n20\n0\n40\n1'], 1));
    expect(inch.units.scale).toBe(25.4);
    expect(inch.bbox.maxX - inch.bbox.minX).toBeCloseTo(50.8, 1);
    const cm = parseDxf(doc([line(0, 0, 10, 0), line(10, 0, 10, 10), line(10, 10, 0, 10), line(0, 10, 0, 0)], 5));
    expect(cm.bbox.maxX).toBeCloseTo(100, 9);
  });

  it('ARC + LINE make a half disc', () => {
    const r = parseDxf(doc(['0\nARC\n10\n0\n20\n0\n40\n10\n50\n0\n51\n180', line(-10, 0, 10, 0)]));
    expect(r.contours).toHaveLength(1);
    expect(r.bbox.maxY).toBeCloseTo(10, 6);
    // Chord tolerance 0.05 mm: inscribed polygon loses ~1 mm².
    expect(Math.abs(Math.abs(signedArea(r.contours[0]!)) - (Math.PI * 100) / 2)).toBeLessThan(1.5);
  });

  it('full ELLIPSE', () => {
    const r = parseDxf(doc(['0\nELLIPSE\n10\n0\n20\n0\n11\n20\n21\n0\n40\n0.5\n41\n0\n42\n6.283185307179586']));
    expect(r.contours).toHaveLength(1);
    expect(r.bbox.maxX).toBeCloseTo(20, 3);
    expect(Math.abs(r.bbox.maxY - 10)).toBeLessThan(0.05);
  });

  it('SPLINE (clamped cubic) closed by a LINE', () => {
    const sp = ['0\nSPLINE\n70\n8\n71\n3\n72\n8\n73\n4', ...[0, 0, 0, 0, 1, 1, 1, 1].map((k) => `40\n${k}`), ...[[0, 0], [10, 20], [30, 20], [40, 0]].map(([x, y]) => `10\n${x}\n20\n${y}\n30\n0`)].join('\n');
    const r = parseDxf(doc([sp, line(40, 0, 0, 0)]));
    expect(r.contours).toHaveLength(1);
    expect(r.bbox.maxY).toBeCloseTo(15, 2);
    expect(r.bbox.maxX).toBeCloseTo(40, 6);
  });

  it('reports skipped entities and open chains', () => {
    const r = parseDxf(doc(['0\nTEXT\n10\n0\n20\n0\n1\nhello', line(0, 0, 10, 0)]));
    expect(r.ignored).toEqual({ TEXT: 1 });
    expect(r.open).toHaveLength(1);
    expect(r.contours).toHaveLength(0);
  });

  it('parts: rectangle and DXF contours moved to the origin', () => {
    expect(rectanglePart(550, 230).contours[0]).toHaveLength(4);
    const r = parseDxf(doc(['0\nCIRCLE\n10\n100\n20\n100\n40\n10']));
    const p = partFromContours(r.contours, 'rond');
    const xs = p.contours[0]!.map((q) => q.x);
    expect(Math.min(...xs)).toBeCloseTo(0, 9);
  });
});
