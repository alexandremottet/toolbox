import { describe, expect, it } from 'vitest';
import {
  arrange,
  arrangerIds,
  expandRect,
  fillStock,
  fillUpperBound,
  fillVariants,
  gapViolations,
  layoutBBox,
  layoutVariants,
  lanePackings,
  rectContains,
  rectOfBBox,
  rectanglePart,
  validateScrews,
} from '../src';
import { lPart, minGap } from './helpers';

const fit = (L: number, a: number, g: number) => (L + g >= a ? Math.floor((L + g) / (a + g)) : 0);

/** Reference: rows of one orientation, the strip left filled in the other, both split directions. */
function twoBlock(W: number, H: number, a: number, b: number, g: number): number {
  let best = 0;
  for (const [p, q] of [[a, b], [b, a]] as const) {
    for (let k = 0; k <= fit(W, p, g); k++) best = Math.max(best, k * fit(H, q, g) + fit(W - k * (p + g), q, g) * fit(H, p, g));
    for (let k = 0; k <= fit(H, q, g); k++) best = Math.max(best, k * fit(W, p, g) + fit(W, q, g) * fit(H - k * (q + g), p, g));
  }
  return best;
}

const BENCH: [number, number, number, number, number][] = [
  [600, 300, 90, 40, 10],
  [550, 230, 120, 60, 20],
  [400, 250, 70, 45, 8],
  [500, 300, 110, 70, 5],
  [360, 140, 100, 50, 10],
  [600, 400, 130, 55, 10],
];

describe('blocks arranger', () => {
  it('is registered and part of auto', () => {
    expect(arrangerIds()).toContain('blocks');
    const r = arrange([{ part: rectanglePart(90, 40), quantity: 7 }], { partGap: 10 });
    expect(r.some((a) => a.arranger === 'blocks')).toBe(true);
  });

  it('without container: n copies, gap kept, compact box', () => {
    const r = arrange([{ part: rectanglePart(90, 40), quantity: 6 }], { partGap: 10 }, 'blocks');
    expect(r.length).toBeGreaterThan(0);
    for (const a of r) {
      expect(a.instances).toHaveLength(6);
      expect(minGap(a.instances)).toBeGreaterThanOrEqual(10 - 1e-6);
    }
    expect(r[0]!.bbox.maxX * r[0]!.bbox.maxY).toBeLessThanOrEqual(190 * 140 + 1e-6);
  });

  it('with container: fits it, mixes orientations, none when too many', () => {
    const c = { partGap: 5, container: { w: 490, h: 290 } };
    const r = arrange([{ part: rectanglePart(110, 70), quantity: 14 }], c, 'blocks');
    expect(r.length).toBeGreaterThan(0);
    for (const a of r) {
      expect(a.bbox.maxX).toBeLessThanOrEqual(490 + 1e-6);
      expect(a.bbox.maxY).toBeLessThanOrEqual(290 + 1e-6);
      expect(minGap(a.instances)).toBeGreaterThanOrEqual(5 - 1e-6);
    }
    expect(new Set(r[0]!.instances.map((i) => i.rotation)).size).toBe(2);
    expect(arrange([{ part: rectanglePart(110, 70), quantity: 17 }], c, 'blocks')).toEqual([]);
  });

  it('leaves mixed part lists to the other arrangers', () => {
    expect(arrange([{ part: rectanglePart(10, 10, 'a'), quantity: 1 }, { part: rectanglePart(20, 10, 'b'), quantity: 1 }], {}, 'blocks')).toEqual([]);
  });

  it('lane packings keep a free lane at least `lane` wide', () => {
    const ps = lanePackings(rectanglePart(90, 40), 590, 290, 10, 22);
    expect(ps.length).toBeGreaterThanOrEqual(3);
    const part = rectanglePart(90, 40);
    const centre = ps[0]!.slots.map((s) => ({ part, rotation: ps[0]!.orients[s.o]!.rotation, x: s.x - ps[0]!.orients[s.o]!.minX, y: s.y - ps[0]!.orients[s.o]!.minY }));
    // Centre row lane: nothing within 11 mm of y = 145.
    for (const i of centre) {
      const b = layoutBBox([i]);
      expect(b.maxY <= 145 - 11 + 1e-6 || b.minY >= 145 + 11 - 1e-6).toBe(true);
    }
  });

  it.each(BENCH)('no grid %ix%i part %ix%i gap %i: matches the 2-block reference', (W, H, a, b, g) => {
    const r = fillStock([{ part: rectanglePart(a, b) }], { w: W, h: H }, { grid: false, clampMargin: 5, partGap: g })!;
    expect(r.count).toBeGreaterThanOrEqual(twoBlock(W - 10, H - 10, a, b, g));
    expect(r.count).toBeLessThanOrEqual(r.upperBound);
    expect(minGap(r.instances)).toBeGreaterThanOrEqual(g - 1e-6);
    expect(rectContains(expandRect(r.stock, -5), rectOfBBox(layoutBBox(r.instances)), 1e-6)).toBe(true);
  });

  it('grid: lanes give more parts on 600 x 400, screws valid', () => {
    const r = fillStock([{ part: rectanglePart(130, 55) }], { w: 600, h: 400 }, { partGap: 10, edgeMargin: 5 })!;
    expect(r.count).toBeGreaterThanOrEqual(22);
    expect(validateScrews(r.instances, r.stock, r.screws, { edgeMargin: 5 })).toEqual([]);
  });
});

describe('fillUpperBound', () => {
  it('rectangles: (a + g)(b + g) over the usable area + gap', () => {
    const s = { w: 400, h: 250 };
    expect(fillUpperBound([{ part: rectanglePart(70, 45) }], s, { grid: false, clampMargin: 5, partGap: 8 })).toBe(Math.floor((398 * 248) / (78 * 53)));
    expect(fillUpperBound([{ part: rectanglePart(70, 45), quantity: 3 }], s, { grid: false, clampMargin: 5, partGap: 8 })).toBe(3);
    expect(fillUpperBound([{ part: rectanglePart(500, 45) }], s, { partGap: 8 })).toBe(0);
  });

  it('contours: material area + gap disc, looser than the bbox', () => {
    const L = lPart(60, 20);
    const ub = fillUpperBound([{ part: L }], { w: 300, h: 300 }, { grid: false, clampMargin: 10, partGap: 4 });
    const area = 60 * 20 + 40 * 20 + Math.PI * 4;
    expect(ub).toBe(Math.floor((284 * 284) / area));
    const r = fillStock([{ part: L }], { w: 300, h: 300 }, { grid: false, clampMargin: 10, partGap: 4 })!;
    expect(r.upperBound).toBe(ub);
    expect(r.count).toBeLessThanOrEqual(ub);
  });
});

describe('fillVariants', () => {
  const part = rectanglePart(90, 40);
  const opts = { partGap: 10, edgeMargin: 5, clampMargin: 5 };
  const vs = fillVariants([{ part }], { w: 600, h: 300 }, opts);

  it('A, B when it gains, C; sorted by count', () => {
    const ids = vs.map((v) => v.id);
    expect(ids).toContain('A');
    expect(ids).toContain('C');
    expect(ids.some((i) => i.startsWith('B'))).toBe(true);
    for (let k = 1; k < vs.length; k++) expect(vs[k - 1]!.count).toBeGreaterThanOrEqual(vs[k]!.count);
    const a = vs.find((v) => v.id === 'A')!;
    for (const v of vs.filter((x) => x.fixing === 'few')) expect(v.count).toBeGreaterThan(a.count);
  });

  it('each variant is valid for its own rules', () => {
    for (const v of vs) {
      expect(v.count).toBeLessThanOrEqual(v.upperBound);
      expect(v.label).not.toBe('');
      expect(v.notes.length).toBeGreaterThan(0);
      if (v.fixing === 'none') {
        expect(v.screws).toEqual([]);
        expect(rectContains(expandRect(v.result.stock, -5), rectOfBBox(layoutBBox(v.result.instances)), 1e-6)).toBe(true);
        expect(v.notes[0]).toMatch(/0 vis \+ 2 sauterelles/);
      } else {
        const rules = { ...opts, minTotal: v.minTotal, minPerQuadrant: v.minPerQuadrant };
        expect(validateScrews(v.result.instances, v.result.stock, v.screws, rules)).toEqual([]);
      }
    }
  });

  it('C sits where A put the stock when the position is free', () => {
    const a = vs.find((v) => v.id === 'A')!;
    const c = vs.find((v) => v.id === 'C')!;
    expect([c.result.stock.x, c.result.stock.y]).toEqual([a.result.stock.x, a.result.stock.y]);
  });

  it('quantity mode: A, smaller B only, C = bbox + clamp margin; smallest stock first', () => {
    const lv = layoutVariants([{ part: rectanglePart(100, 50), quantity: 4 }], { partGap: 10, clampMargin: 10 });
    expect(lv.map((v) => v.id)).toEqual(expect.arrayContaining(['A', 'C']));
    for (const v of lv) expect(v.count).toBe(4);
    for (let k = 1; k < lv.length; k++) expect(lv[k - 1]!.result.stock.w * lv[k - 1]!.result.stock.h).toBeLessThanOrEqual(lv[k]!.result.stock.w * lv[k]!.result.stock.h + 1e-6);
    const c = lv.find((v) => v.id === 'C')!;
    expect(rectContains(expandRect(c.result.stock, -10), rectOfBBox(layoutBBox(c.result.instances)), 1e-6)).toBe(true);
  });
});

describe('gapViolations', () => {
  const p = rectanglePart(50, 20);
  it('flags close, touching and crossing pairs only', () => {
    const at = (x: number, y: number, rotation = 0) => ({ part: p, x, y, rotation });
    expect(gapViolations([at(0, 0), at(60, 0)], 10)).toEqual([]);
    expect(gapViolations([at(0, 0), at(55, 0)], 10).map((v) => v.instances)).toEqual([[0, 1]]);
    expect(gapViolations([at(0, 0), at(10, 5)], 1)[0]!.message).toMatch(/chevauchent/);
    // Plus shape: no vertex inside the other, edges cross.
    expect(gapViolations([at(0, 0), { part: p, x: 35, y: -15, rotation: 90 }], 1)).toHaveLength(1);
  });
});

describe('blocks cache', () => {
  it('a resized part with the same id gets its own packing', () => {
    const c = { partGap: 10, container: { w: 400, h: 200 } };
    arrange([{ part: rectanglePart(50, 20, 'same'), quantity: 4 }], c, 'blocks');
    const r = arrange([{ part: rectanglePart(90, 60, 'same'), quantity: 4 }], c, 'blocks');
    for (const a of r) expect(minGap(a.instances)).toBeGreaterThanOrEqual(10 - 1e-6);
  });
});
