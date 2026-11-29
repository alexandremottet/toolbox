import { describe, expect, it } from 'vitest';
import { type Instance, type Job, type Rect, compareJobs, rectanglePart, screwsInStock, sharedDrilling, validateScrews } from '../src';

const opts = { screwFootprint: 12 };
const at = (w: number, h: number, x: number, y: number, id: string): Instance => ({ part: rectanglePart(w, h, id), x, y, rotation: 0 });
const job = (instances: Instance[], stock: Rect, o = opts): Job => ({ instances, stock, screws: screwsInStock(instances, stock, o) });

// Standard 550 x 230 stock at (25, 35): centre (300, 150) on a grid hole.
const STOCK = { x: 25, y: 35, w: 550, h: 230 };
const jef = () => job([at(260, 100, 30, 40, 'jef'), at(260, 100, 310, 40, 'jef'), at(260, 100, 30, 160, 'jef'), at(260, 100, 310, 160, 'jef')], STOCK);
const tod = () => job([at(520, 80, 40, 60, 'tod'), at(520, 80, 40, 160, 'tod')], STOCK);
const keys = (s: { i: number; j: number }[]) => s.map((h) => `${h.i},${h.j}`).sort();

describe('compareJobs', () => {
  it('identical jobs share everything', () => {
    const c = compareJobs(jef(), jef(), { a: opts, b: opts });
    expect(c.compatible && c.sameSize && c.samePosition).toBe(true);
    expect(c.common).toHaveLength(15);
    expect(c.onlyA).toEqual([]);
    expect(c.onlyB).toEqual([]);
    expect(keys(c.validBoth)).toEqual(keys(c.common));
    const s = sharedDrilling(jef(), jef(), { a: opts, b: opts });
    expect(s.ok).toBe(true);
    expect(keys(s.screws)).toEqual(keys(jef().screws));
  });

  it('jef / tod: cross of 15 vs rows, holes valid for both found', () => {
    const c = compareJobs(jef(), tod(), { a: opts, b: opts });
    expect(c.sameSize && c.samePosition).toBe(true);
    expect(c.holes.find((h) => h.i === 6 && h.j === 3)).toMatchObject({ usedA: true, usedB: true, validA: true, validB: true });
    expect(c.holes.find((h) => h.i === 6 && h.j === 2)).toMatchObject({ usedA: true, usedB: false, validB: false });
    expect(c.onlyB.length).toBeGreaterThan(0);
    // Centre row (11) + column ends (300, 50) and (300, 250).
    expect(c.validBoth).toHaveLength(13);
  });

  it('shared drilling meets both jobs rules with the same list', () => {
    const a = jef();
    const b = tod();
    for (const mode of ['used', 'all'] as const) {
      const s = sharedDrilling(a, b, { a: opts, b: opts }, mode);
      expect(s.ok).toBe(true);
      expect(s.screws.length).toBeGreaterThanOrEqual(4);
      expect(validateScrews(a.instances, a.stock!, s.screws, opts)).toEqual([]);
      expect(validateScrews(b.instances, b.stock!, s.screws, opts)).toEqual([]);
    }
  });

  it('shared set below a job rule reports its violations', () => {
    const s = sharedDrilling(jef(), tod(), { a: { ...opts, minPerQuadrant: 8 }, b: opts });
    expect(s.ok).toBe(false);
    expect(s.violationsA.map((v) => v.kind)).toContain('minPerQuadrant');
    expect(s.violationsB).toEqual([]);
  });

  it('different stock position: compared, no shared drilling', () => {
    const b = job(tod().instances, { ...STOCK, x: 30 });
    const c = compareJobs(jef(), b, { a: opts, b: opts });
    expect(c.sameSize).toBe(true);
    expect(c.samePosition).toBe(false);
    const s = sharedDrilling(jef(), b, { a: opts, b: opts });
    expect(s.ok).toBe(false);
    expect(s.notes[0]).toMatch(/même position/);
  });

  it('different pitch is incompatible', () => {
    const c = compareJobs(jef(), tod(), { a: opts, b: { ...opts, pitchX: 40, pitchY: 40 } });
    expect(c.compatible).toBe(false);
    expect(c.paramDiffs.map((d) => d.key)).toEqual(['pitchX', 'pitchY']);
    expect(sharedDrilling(jef(), tod(), { a: opts, b: { ...opts, pitchX: 40, pitchY: 40 } }).ok).toBe(false);
  });
});
