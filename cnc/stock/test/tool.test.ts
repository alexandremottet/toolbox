import { describe, expect, it } from 'vitest';
import {
  type Instance,
  type Part,
  type Vec2,
  arrange,
  autoLayout,
  distToSegment,
  expandRect,
  fillStock,
  fillUpperBound,
  fillVariants,
  gapViolations,
  layoutBBox,
  layoutContours,
  minimumStock,
  partFromContours,
  rectContains,
  rectOfBBox,
  rectanglePart,
  stockInRect,
  stockNoGrid,
  validateScrews,
} from '../src';
import { lPart, minGap } from './helpers';

const sq = (x: number, y: number, s: number) => [
  { x, y },
  { x: x + s, y },
  { x: x + s, y: y + s },
  { x, y: y + s },
];
/** 120 × 120 frame with a 70 × 70 window: screws can go in the hole. */
const frame: Part = partFromContours([sq(0, 0, 120), sq(25, 25, 70)], 'frame');

function screwDist(instances: Instance[], s: Vec2): number {
  let d = Infinity;
  for (const c of layoutContours(instances)) for (let i = 0; i < c.length; i++) d = Math.min(d, distToSegment(s, c[i]!, c[(i + 1) % c.length]!));
  return d;
}

const clearance = 10 / 2 + 6;

describe('tool border (toolDiameter)', () => {
  it('T = 0 gives the same results as before', () => {
    const items = [{ part: rectanglePart(120, 60) }];
    const stock = { w: 550, h: 230 };
    const a = fillStock(items, stock, { partGap: 10 })!;
    const b = fillStock(items, stock, { partGap: 10, toolDiameter: 0 })!;
    expect(b).toEqual(a);
    const q = [{ part: lPart(100, 30), quantity: 3 }];
    expect(autoLayout(q, { partGap: 5, toolDiameter: 0 })).toEqual(autoLayout(q, { partGap: 5 }));
    expect(fillUpperBound(items, stock, { partGap: 10, toolDiameter: 0 })).toBe(fillUpperBound(items, stock, { partGap: 10 }));
    expect(stockNoGrid(a.instances, { toolDiameter: 0 })).toEqual(stockNoGrid(a.instances));
  });

  it('screws keep clearance + T from the raw contour, holes included', () => {
    for (const T of [0, 3, 6]) {
      const inst = [{ part: frame, x: 0, y: 0, rotation: 0 }];
      const r = minimumStock(inst, { toolDiameter: T, minTotal: 1, minPerQuadrant: 0 })!;
      expect(r).not.toBeNull();
      for (const s of r.screws) expect(screwDist(r.instances, s)).toBeGreaterThanOrEqual(clearance + T - 1e-6);
      const all = stockInRect(r.instances, { x: r.stock.x - 100, y: r.stock.y - 100, w: r.stock.w + 200, h: r.stock.h + 200 }, { toolDiameter: T });
      for (const s of all.screws) expect(screwDist(all.instances, s)).toBeGreaterThanOrEqual(clearance + T - 1e-6);
    }
  });

  it('a screw in a hole, valid at T = 0, is too close with T', () => {
    // Window centre is 35 mm from its edges: ok with 11 + 6, not with 11 + 25.
    const inst = [{ part: frame, x: -60, y: -60, rotation: 0 }];
    const s = { x: -300, y: -300, w: 600, h: 600 };
    const o = { minTotal: 0, minPerQuadrant: 0 };
    expect(validateScrews(inst, s, [{ x: 0, y: 0 }], { ...o, toolDiameter: 6 })).toEqual([]);
    expect(validateScrews(inst, s, [{ x: 0, y: 0 }], { ...o, toolDiameter: 25 }).map((v) => v.kind)).toEqual(['tooClose']);
  });

  it('parts stay edgeMargin + T from the stock edge', () => {
    const inst = [{ part: rectanglePart(100, 100), x: 0, y: 0, rotation: 0 }];
    const r = minimumStock(inst, { toolDiameter: 6 })!;
    expect(rectContains(r.stock, expandRect(rectOfBBox(layoutBBox(r.instances)), 5 + 6), 1e-6)).toBe(true);
    const tight = { x: -5, y: -5, w: 110, h: 110 };
    expect(validateScrews(inst, tight, [], { minTotal: 0, minPerQuadrant: 0 })).toEqual([]);
    expect(validateScrews(inst, tight, [], { minTotal: 0, minPerQuadrant: 0, toolDiameter: 1 }).map((v) => v.kind)).toEqual(['partOutsideStock']);
  });

  it('every arranger keeps raw gaps ≥ max(partGap, T)', () => {
    const items = [
      { part: lPart(100, 30), quantity: 3 },
      { part: rectanglePart(60, 40), quantity: 2 },
    ];
    for (const id of ['shelf', 'contour']) for (const a of arrange(items, { partGap: 5, toolDiameter: 4 }, id)) expect(minGap(a.instances)).toBeGreaterThanOrEqual(5 - 1e-6);
    for (const a of arrange([{ part: rectanglePart(60, 40), quantity: 6 }], { partGap: 5, toolDiameter: 4 }, 'blocks')) expect(minGap(a.instances)).toBeGreaterThanOrEqual(5 - 1e-6);
  });

  it('gapViolations: borders may overlap, raw gap ≥ max(partGap, T)', () => {
    const inst = [
      { part: rectanglePart(50, 50), x: 0, y: 0, rotation: 0 },
      { part: rectanglePart(50, 50), x: 60, y: 0, rotation: 0 },
    ];
    expect(gapViolations(inst, 10)).toEqual([]);
    expect(gapViolations(inst, 10, 1)).toEqual([]);
    expect(gapViolations(inst, 4, 12).map((v) => v.kind)).toEqual(['partGap']);
    expect(gapViolations(inst, 4, 3)).toEqual([]);
  });

  it('fill: valid, raw gaps ≥ max(partGap, T), margins kept, large T places fewer', () => {
    const items = [{ part: rectanglePart(100, 50) }];
    const stock = { w: 550, h: 330 };
    const base = fillStock(items, stock, { partGap: 5 })!.count;
    let prev = Infinity;
    for (const T of [0, 2, 4, 6, 10]) {
      const o = { partGap: 5, toolDiameter: T };
      const r = fillStock(items, stock, o)!;
      expect(r.violations).toEqual([]);
      expect(validateScrews(r.instances, r.stock, r.screws, o)).toEqual([]);
      expect(gapViolations(r.instances, 5, T)).toEqual([]);
      if (r.count > 1) expect(minGap(r.instances)).toBeGreaterThanOrEqual(Math.max(5, T) - 1e-6);
      expect(rectContains(r.stock, expandRect(rectOfBBox(layoutBBox(r.instances)), 5 + T), 1e-6)).toBe(true);
      for (const s of r.screws) expect(screwDist(r.instances, s)).toBeGreaterThanOrEqual(clearance + T - 1e-6);
      // Heuristic count is not monotonic in T (25 at T=0, 26 at T=1 seen), so only the bound is checked.
      expect(r.count).toBeLessThanOrEqual(r.upperBound);
      prev = r.count;
    }
    expect(prev).toBeLessThan(base);
  });

  it('no-grid fill and stockNoGrid add T to the clamp margin', () => {
    const r = fillStock([{ part: rectanglePart(100, 50) }], { w: 360, h: 140, x: 0, y: 0 }, { grid: false, clampMargin: 10, partGap: 10, toolDiameter: 5 })!;
    expect(rectContains(expandRect(r.stock, -15), rectOfBBox(layoutBBox(r.instances)), 1e-6)).toBe(true);
    expect(minGap(r.instances)).toBeGreaterThanOrEqual(10 - 1e-6);
    const ng = stockNoGrid([{ part: rectanglePart(100, 50), x: 0, y: 0, rotation: 0 }], { clampMargin: 10, toolDiameter: 5 })!;
    expect(ng.stock).toEqual({ x: 0, y: 0, w: 130, h: 80 });
  });

  it('upper bound accounts for T', () => {
    // Rectangle: usable (550 - 2·(5+T) + G) × (230 - 2·(5+T) + G), G = max(g, T), part (a + G)(b + G).
    const items = [{ part: rectanglePart(100, 50) }];
    const ub = (T: number) => fillUpperBound(items, { w: 550, h: 230 }, { partGap: 10, toolDiameter: T });
    expect(ub(0)).toBe(Math.floor((540 + 10) * (220 + 10) / (110 * 60)));
    expect(ub(5)).toBe(Math.floor((530 + 10) * (210 + 10) / (110 * 60)));
    expect(ub(15)).toBe(Math.floor((510 + 15) * (190 + 15) / (115 * 65)));
    expect(ub(5)).toBeLessThan(ub(0));
    const l = [{ part: lPart(100, 30) }];
    expect(fillUpperBound(l, { w: 550, h: 230 }, { partGap: 10, toolDiameter: 5 })).toBeLessThan(fillUpperBound(l, { w: 550, h: 230 }, { partGap: 10 }));
  });

  it('fill variants all honour T', () => {
    const items = [{ part: rectanglePart(120, 60) }];
    for (const v of fillVariants(items, { w: 550, h: 230 }, { partGap: 5, toolDiameter: 6 })) {
      expect(gapViolations(v.result.instances, 5, 6)).toEqual([]);
      const m = v.fixing === 'none' ? 20 + 6 : 5 + 6;
      expect(rectContains(v.result.stock, expandRect(rectOfBBox(layoutBBox(v.result.instances)), m), 1e-6)).toBe(true);
      for (const s of v.screws) expect(screwDist(v.result.instances, s)).toBeGreaterThanOrEqual(clearance + 6 - 1e-6);
    }
  });
});
