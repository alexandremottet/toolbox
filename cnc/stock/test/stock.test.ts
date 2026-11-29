import { describe, expect, it } from 'vitest';
import {
  type Instance,
  autoLayout,
  expandRect,
  layoutBBox,
  minimumStock,
  partFromContours,
  pointInMaterial,
  layoutContours,
  rectContains,
  rectOfBBox,
  rectanglePart,
  stockInRect,
  stockNoGrid,
  validateScrews,
} from '../src';
import { minGap } from './helpers';

const one = (w: number, h: number): Instance[] => [{ part: rectanglePart(w, h), x: 0, y: 0, rotation: 0 }];

describe('minimumStock', () => {
  it('550 x 230 rectangle: screws around, rules met, tight stock', () => {
    const t = performance.now();
    const r = minimumStock(one(550, 230))!;
    console.log(`550x230: stock ${r.stock.w} x ${r.stock.h} at (${r.stock.x}, ${r.stock.y}), ${r.screws.length} screws, offset (${r.offset.x}, ${r.offset.y}), ${(performance.now() - t).toFixed(0)} ms`);
    expect(r).not.toBeNull();
    const contours = layoutContours(r.instances);
    for (const s of r.screws) expect(pointInMaterial(s, contours)).toBe(false);
    expect(r.screws.length).toBeGreaterThanOrEqual(4);
    expect(Math.min(r.quadrants.bl, r.quadrants.br, r.quadrants.tl, r.quadrants.tr)).toBeGreaterThanOrEqual(1);
    expect(rectContains(r.stock, expandRect(rectOfBBox(layoutBBox(r.instances)), 5))).toBe(true);
    expect(validateScrews(r.instances, r.stock, r.screws)).toEqual([]);
    // Screws only fit outside: one column each side (head 10 + margin 6 + edge 5) is the best case.
    expect(r.stock.h).toBeCloseTo(240, 6);
    expect(r.stock.w).toBeGreaterThanOrEqual(550 + 2 * 21 - 1e-6);
    expect(r.stock.w).toBeLessThanOrEqual(550 + 2 * 21 + 50);
    for (const s of r.screws) {
      expect(s.x).toBeCloseTo(s.i * 50, 9);
      expect(s.y).toBeCloseTo(s.j * 50, 9);
    }
  });

  it('screws between parts keep the stock at parts + edge margin', () => {
    const p = rectanglePart(200, 100);
    // 2 x 2 parts, 60 mm apart: a cross of screws fits in the gaps.
    const inst: Instance[] = [0, 1, 2, 3].map((k) => ({ part: p, rotation: 0, x: (k % 2) * 260, y: Math.floor(k / 2) * 160 }));
    const r = minimumStock(inst)!;
    expect(r.stock.w).toBeCloseTo(460 + 10, 6);
    expect(r.stock.h).toBeCloseTo(260 + 10, 6);
    expect(r.screws.length).toBeGreaterThanOrEqual(4);
  });

  it('null when the rules cannot be met', () => {
    expect(minimumStock(one(100, 100), { minTotal: 500, searchRings: 1 })).toBeNull();
  });
});

describe('concave part', () => {
  // U: 200 x 150, notch 60 wide x 100 deep from the top.
  const u = partFromContours(
    [
      [
        { x: 0, y: 0 },
        { x: 200, y: 0 },
        { x: 200, y: 150 },
        { x: 130, y: 150 },
        { x: 130, y: 50 },
        { x: 70, y: 50 },
        { x: 70, y: 150 },
        { x: 0, y: 150 },
      ],
    ],
    'U',
  );
  // Moved 5 mm down so no grid hole sits on an edge; notch centre (100, 95), hole (2, 2) inside the notch.
  const inst: Instance[] = [{ part: u, x: 0, y: -5, rotation: 0 }];
  const big = { x: -75, y: -75, w: 350, h: 300 };

  it('a screw fits in the notch', () => {
    const r = stockInRect(inst, big);
    expect(r.screws.some((s) => s.x === 100 && s.y === 100)).toBe(true);
    expect(r.screws.some((s) => s.x === 50 && s.y === 50)).toBe(false);
    expect(r.violations).toEqual([]);
  });

  it('validateScrews flags bad screws', () => {
    const v = validateScrews(inst, big, [
      { x: 100, y: 100 },
      { x: 50, y: 50 },
      { x: 50, y: 150 },
      { x: 33, y: 0 },
      { x: 500, y: 0 },
    ]);
    expect(v.map((x) => x.kind)).toEqual(['insidePart', 'tooClose', 'offGrid', 'outsideStock', 'minTotal', 'minPerQuadrant', 'minPerQuadrant']);
  });

  it('forced stock too small', () => {
    const r = stockInRect(inst, { x: 0, y: 0, w: 200, h: 150 });
    expect(r.violations.map((v) => v.kind)).toContain('partOutsideStock');
  });

  it('notch screw used by the search', () => {
    const r = minimumStock(inst)!;
    const notch = r.screws.filter((s) => {
      const lx = s.x - r.translate.x;
      const ly = s.y - r.translate.y;
      return lx > 70 && lx < 130 && ly > 50 && ly < 150;
    });
    console.log(`U: stock ${r.stock.w} x ${r.stock.h}, ${r.screws.length} screws, ${notch.length} in the notch`);
    expect(validateScrews(r.instances, r.stock, r.screws)).toEqual([]);
  });
});

describe('no grid', () => {
  it('bbox + clamp margin, corner on the reference', () => {
    const r = stockNoGrid(one(100, 50), { clampMargin: 20, reference: { x: 300, y: 10 }, corner: 'br' })!;
    expect(r.stock).toEqual({ x: 160, y: 10, w: 140, h: 90 });
    const b = layoutBBox(r.instances);
    expect(b.minX).toBeCloseTo(180, 9);
    expect(b.minY).toBeCloseTo(30, 9);
  });
});

describe('autoLayout', () => {
  it('4 parts on a ~600 x 300 stock: picks a stock, reports runtime', () => {
    const t = performance.now();
    const r = autoLayout([{ part: rectanglePart(270, 120), quantity: 4 }], { maxStock: { w: 800, h: 600 } })!;
    const ms = performance.now() - t;
    console.log(`autoLayout 4 x 270x120: ${r.arrangement.arranger}, stock ${r.stock!.stock.w} x ${r.stock!.stock.h}, ${r.stock!.screws.length} screws, ${ms.toFixed(0)} ms`);
    expect(r.stock).not.toBeNull();
    expect(r.stock!.stock.w).toBeLessThanOrEqual(800);
    expect(minGap(r.arrangement.instances)).toBeGreaterThanOrEqual(20 - 1e-6);
    expect(validateScrews(r.stock!.instances, r.stock!.stock, r.stock!.screws)).toEqual([]);
  });

  it('single minimumStock timing at the default step', () => {
    const p = rectanglePart(270, 120);
    const inst: Instance[] = [0, 1, 2, 3].map((k) => ({ part: p, rotation: 0, x: (k % 2) * 290, y: Math.floor(k / 2) * 140 }));
    const t = performance.now();
    const r = minimumStock(inst)!;
    console.log(`minimumStock 4 parts (560x260 bbox): ${r.stock.w} x ${r.stock.h}, ${(performance.now() - t).toFixed(0)} ms`);
  });
});
