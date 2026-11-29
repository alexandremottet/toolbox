import { describe, expect, it } from 'vitest';
import { type ArrangeItem, arrange, arrangerIds, bboxArea, instanceBBox, partFromContours, rectanglePart } from '../src';
import { lPart, minGap } from './helpers';

describe('instances', () => {
  it('rotated bbox comes from rotated points', () => {
    const b = instanceBBox({ part: rectanglePart(10, 10), x: 0, y: 0, rotation: 45 });
    expect(b.maxX - b.minX).toBeCloseTo(10 * Math.SQRT2, 9);
    const disc = partFromContours([Array.from({ length: 64 }, (_, k) => ({ x: 5 * Math.cos((k * Math.PI) / 32), y: 5 * Math.sin((k * Math.PI) / 32) }))], 'disc');
    const d = instanceBBox({ part: disc, x: 0, y: 0, rotation: 33 });
    // A disc's bbox does not grow when rotated (a rotated bbox would).
    expect(d.maxX - d.minX).toBeLessThan(10.01);
  });
});

describe('arrangers', () => {
  const gap = 20;
  const items: ArrangeItem[] = [
    { part: rectanglePart(100, 60, 'r'), quantity: 3 },
    { part: lPart(120, 30), quantity: 2 },
  ];

  it('registers shelf and contour', () => {
    expect(arrangerIds()).toEqual(expect.arrayContaining(['shelf', 'contour']));
    expect(() => arrange(items, {}, 'nope')).toThrow();
  });

  for (const id of ['shelf', 'contour']) {
    it(`${id}: every candidate keeps the gap, no overlap`, () => {
      const cands = arrange(items, { partGap: gap }, id);
      expect(cands.length).toBeGreaterThan(0);
      for (const c of cands) {
        expect(c.instances).toHaveLength(5);
        expect(minGap(c.instances)).toBeGreaterThanOrEqual(gap - 1e-6);
        expect(c.bbox.minX).toBeCloseTo(0, 9);
        expect(c.bbox.minY).toBeCloseTo(0, 9);
      }
    });
  }

  it('contour beats bbox on interlocking L shapes', () => {
    const L = [{ part: lPart(200, 20), quantity: 2 }];
    const shelf = arrange(L, { partGap: 10 }, 'shelf')[0]!;
    const contour = arrange(L, { partGap: 10, resolution: 1 }, 'contour')[0]!;
    expect(minGap(contour.instances)).toBeGreaterThanOrEqual(10 - 1e-6);
    expect(bboxArea(contour.bbox)).toBeLessThan(0.75 * bboxArea(shelf.bbox));
  });

  it('runtime for 4 to 10 parts', () => {
    for (const n of [4, 10]) {
      const its: ArrangeItem[] = [
        { part: rectanglePart(120, 80, 'a'), quantity: Math.ceil(n / 2) },
        { part: lPart(100, 30), quantity: Math.floor(n / 2) },
      ];
      for (const id of ['shelf', 'contour']) {
        const t = performance.now();
        const c = arrange(its, { partGap: 20 }, id);
        const ms = performance.now() - t;
        console.log(`arrange ${id} ${n} parts: ${c.length} candidates, ${ms.toFixed(0)} ms, best bbox ${(bboxArea(c[0]!.bbox) / 100).toFixed(0)} cm²`);
        expect(ms).toBeLessThan(5000);
      }
    }
  });
});
