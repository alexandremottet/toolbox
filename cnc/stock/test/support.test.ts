import { describe, expect, it } from 'vitest';
import { type Contour, type Rect, circle, cw, distToContour, gaugeDxf, gridGauge, parseDxf, pieceMesh, pointInContour, signedArea, supportPiece, triangleCount } from '../src';

const stock: Rect = { x: 10, y: 10, w: 260, h: 200 };
const holes: Contour[] = [cw(circle({ x: 100, y: 100 }, 5, 32)), cw(circle({ x: 160, y: 60 }, 3, 32)), cw(circle({ x: 166.5, y: 60 }, 3, 32))];

describe('supportPiece', () => {
  it('reliefs around through holes, screws on grid holes clear of reliefs and edge', () => {
    const { piece, warnings } = supportPiece(stock, { holes, thickness: 10, stockThickness: 4 });
    expect(warnings).toEqual([]);
    expect(piece.bbox).toEqual({ minX: 10.5, minY: 10.5, maxX: 269.5, maxY: 209.5 });
    expect(piece.cutouts).toHaveLength(3);
    expect(-signedArea(holes[0]!)).toBeLessThan(signedArea(piece.cutouts![0]!));
    for (const p of piece.cutouts![0]!) expect(distToContour(p, holes[0]!)).toBeLessThanOrEqual(1 + 1e-6);
    const [a, b] = [piece.cutouts![1]!, piece.cutouts![2]!];
    expect(a.some((p) => pointInContour(p, b)) || b.some((p) => pointInContour(p, a))).toBe(false);
    const screws = piece.holes.filter((h) => h.counterbore);
    expect(screws.length).toBeGreaterThanOrEqual(2);
    for (const s of screws) {
      expect(s.x % 50).toBeCloseTo(0, 9);
      expect(s.y % 50).toBeCloseTo(0, 9);
      for (const c of piece.cutouts!) expect(distToContour(s, c)).toBeGreaterThanOrEqual(5.5 + 3 - 1e-6);
      expect(s.x - 10.5).toBeGreaterThanOrEqual(8.5);
    }
    expect(screws.some((s) => s.x === 100 && s.y === 100)).toBe(false);
    expect(triangleCount(pieceMesh(piece))).toBeGreaterThan(0);
  });

  it('stock screws pass through and are not reused; warns below 2 screws', () => {
    const { piece } = supportPiece(stock, { holes: [], thickness: 10, stockThickness: 4, passScrews: [{ x: 50, y: 50 }] });
    expect(piece.holes.find((h) => h.x === 50 && h.y === 50)).toEqual({ x: 50, y: 50, d: 6.5 });
    const tiny = supportPiece({ x: 60, y: 60, w: 30, h: 30 }, { holes: [], thickness: 10, stockThickness: 4 });
    expect(tiny.warnings[0]).toMatch(/0 vis/);
  });

  it('gridGauge raises the locating pieces above support + stock', () => {
    const g = gridGauge(stock, { thickness: 12, support: { holes, thickness: 10, stockThickness: 4 } });
    const sup = g.pieces.find((p) => p.name === 'Support')!;
    expect(sup.thickness).toBe(10);
    for (const p of g.pieces.filter((q) => q !== sup)) {
      expect(p.thickness).toBe(14);
      for (const h of p.holes) expect(h.counterbore!.depth).toBeCloseTo(8.5, 9);
    }
    expect(gridGauge(stock, { thickness: 20, support: { holes, thickness: 10, stockThickness: 4 } }).pieces[0]!.thickness).toBe(20);
  });
});

describe('gaugeDxf', () => {
  it('one layer per piece with outline, holes and cut-outs', () => {
    const g = gridGauge(stock, { support: { holes, thickness: 10, stockThickness: 4 } });
    const text = gaugeDxf(g.pieces);
    for (const n of ['COIN', 'SUPPORT', 'LAMAGES']) expect(text).toContain(`\n2\n${n}\n`);
    const r = parseDxf(text);
    const n = g.pieces.reduce((k, p) => k + 1 + (p.cutouts?.length ?? 0) + p.holes.length + p.holes.filter((h) => h.counterbore).length, 0);
    expect(r.contours).toHaveLength(n);
    expect(r.units.code).toBe(4);
  });
});
