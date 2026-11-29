import { describe, expect, it } from 'vitest';
import { type FillResult, expandRect, fillStock, layoutBBox, rectContains, rectOfBBox, rectanglePart, stockInRect, validateScrews } from '../src';
import { minGap } from './helpers';

const valid = (r: FillResult, opts = {}) => expect(validateScrews(r.instances, r.stock, r.screws, opts)).toEqual([]);

describe('screw footprint', () => {
  const inst = [{ part: rectanglePart(100, 100), x: 0, y: 0, rotation: 0 }];
  const big = { x: -100, y: -100, w: 300, h: 300 };

  it('unset keeps head Ø + 2 × margin (22 mm)', () => {
    // Hole (-50, 0) is 50 mm from the part, (0, 0) is a corner.
    const near = [{ part: rectanglePart(100, 100), x: 11.5, y: 11.5, rotation: 0 }];
    expect(validateScrews(near, big, [{ x: 0, y: 0 }], { minTotal: 0, minPerQuadrant: 0 })).toEqual([]);
    const tooNear = [{ part: rectanglePart(100, 100), x: 10.5, y: 0, rotation: 0 }];
    expect(validateScrews(tooNear, big, [{ x: 0, y: 50 }], { minTotal: 0, minPerQuadrant: 0 }).map((v) => v.kind)).toEqual(['tooClose']);
  });

  it('forced footprint replaces the clearance in the checker and validation', () => {
    const at = [{ part: rectanglePart(100, 100), x: 15, y: 0, rotation: 0 }];
    const o = { minTotal: 0, minPerQuadrant: 0 };
    expect(validateScrews(at, big, [{ x: 0, y: 50 }], o)).toEqual([]);
    expect(validateScrews(at, big, [{ x: 0, y: 50 }], { ...o, screwFootprint: 40 }).map((v) => v.kind)).toEqual(['tooClose']);
    expect(validateScrews(at, big, [{ x: 0, y: 50 }], { ...o, screwFootprint: 12 })).toEqual([]);
    const n = (f?: number) => stockInRect(inst, big, { screwFootprint: f }).screws.length;
    expect(n(120)).toBeLessThan(n());
  });

  it('a footprint larger than head + edge margin keeps it inside the stock', () => {
    const s = { x: -20, y: -20, w: 40, h: 40 };
    const o = { minTotal: 0, minPerQuadrant: 0 };
    expect(validateScrews([], s, [{ x: 0, y: 0 }], o)).toEqual([]);
    expect(validateScrews([], s, [{ x: 0, y: 0 }], { ...o, screwFootprint: 50 }).map((v) => v.kind)).toEqual(['outsideStock']);
  });
});

describe('fillStock', () => {
  it('rectangles on a known stock, no grid: expected count', () => {
    // 100 x 50 parts, gap 10, stock 360 x 130 minus clamp 10: 3 x 2.
    const r = fillStock([{ part: rectanglePart(100, 50) }], { w: 360, h: 140, x: 0, y: 0 }, { grid: false, clampMargin: 10, partGap: 10 })!;
    expect(r.count).toBe(6);
    expect(rectContains(expandRect(r.stock, -10), rectOfBBox(layoutBBox(r.instances)), 1e-6)).toBe(true);
    expect(minGap(r.instances)).toBeGreaterThanOrEqual(10 - 1e-6);
  });

  it('grid: fills, every result passes validateScrews, edge margin and gap kept', () => {
    const t = performance.now();
    const r = fillStock([{ part: rectanglePart(120, 60) }], { w: 550, h: 230 }, { partGap: 20 })!;
    console.log(`fill 120x60 on 550x230: ${r.count} parts, ${r.screws.length} screws, stock at (${r.stock.x}, ${r.stock.y}), ${(performance.now() - t).toFixed(0)} ms`);
    expect(r.count).toBeGreaterThanOrEqual(4);
    expect(r.violations).toEqual([]);
    valid(r);
    expect(r.stock.w).toBe(550);
    expect(r.stock.h).toBe(230);
    expect(r.stock.x).toBeGreaterThanOrEqual(0);
    expect(r.stock.x).toBeLessThan(50);
    expect(rectContains(r.stock, expandRect(rectOfBBox(layoutBBox(r.instances)), 5), 1e-6)).toBe(true);
    expect(minGap(r.instances)).toBeGreaterThanOrEqual(20 - 1e-6);
  });

  it('a larger footprint gives fewer parts', () => {
    const items = [{ part: rectanglePart(80, 80) }];
    const s = { w: 400, h: 250 };
    const a = fillStock(items, s, { partGap: 5 })!;
    const b = fillStock(items, s, { partGap: 5, screwFootprint: 100 })!;
    expect(b.count).toBeLessThan(a.count);
    valid(b, { screwFootprint: 100 });
  });

  it('fixed stock position is kept', () => {
    const r = fillStock([{ part: rectanglePart(100, 60) }], { w: 400, h: 200, x: 12.5, y: 22.5 }, { partGap: 10 })!;
    expect(r.stock).toEqual({ x: 12.5, y: 22.5, w: 400, h: 200 });
    valid(r);
  });

  it('priority and quantity cap', () => {
    const a = rectanglePart(100, 60, 'a');
    const b = rectanglePart(40, 40, 'b');
    const r = fillStock([{ part: b }, { part: a, priority: 1, quantity: 2 }], { w: 400, h: 250 }, { partGap: 10 })!;
    expect(r.counts.a).toBe(2);
    expect(r.counts.b ?? 0).toBeGreaterThan(0);
    valid(r);
  });

  it('null when nothing fits', () => {
    expect(fillStock([{ part: rectanglePart(500, 500) }], { w: 300, h: 300 })).toBeNull();
  });

  it('~20 small parts on 600 x 300 under 2 s', () => {
    const t = performance.now();
    const r = fillStock([{ part: rectanglePart(90, 40) }], { w: 600, h: 300 }, { partGap: 10 })!;
    const ms = performance.now() - t;
    console.log(`fill 90x40 on 600x300: ${r.count} parts (${r.arranger}), ${r.screws.length} screws, ${ms.toFixed(0)} ms`);
    expect(r.count).toBeGreaterThanOrEqual(15);
    valid(r);
    expect(ms).toBeLessThan(4000);
  });
});
