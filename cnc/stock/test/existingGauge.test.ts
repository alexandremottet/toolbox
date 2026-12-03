import { describe, expect, it } from 'vitest';
import { type Instance, type StockAnchor, fillStock, gaugeFit, gridGauge, layoutVariants, minimumStock, rectanglePart } from '../src';

const one = (w: number, h: number): Instance[] => [{ part: rectanglePart(w, h), x: 0, y: 0, rotation: 0 }];
const mod = (v: number, p: number): number => +((((v % p) + p) % p).toFixed(6));
const corner = (r: { x: number; y: number; w: number; h: number }, a: StockAnchor) => ({
  x: a.corner === 'bl' || a.corner === 'tl' ? r.x : r.x + r.w,
  y: a.corner === 'bl' || a.corner === 'br' ? r.y : r.y + r.h,
});

describe('gaugeFit', () => {
  it('reads the corner hole offset and arms of the generated jig, every corner', () => {
    const stock = { x: 23, y: 37, w: 300, h: 200 };
    for (const c of ['bl', 'br', 'tl', 'tr'] as const) {
      const g = gridGauge(stock, { corner: c });
      const f = gaugeFit(stock, { corner: c });
      const sx = c === 'bl' || c === 'tl' ? stock.x - g.holeColumnX! : g.holeColumnX! - (stock.x + stock.w);
      const sy = c === 'bl' || c === 'br' ? stock.y - g.holeRowY! : g.holeRowY! - (stock.y + stock.h);
      expect(f).toEqual({ offsetX: sx, offsetY: sy, armX: 300, armY: 200 });
      expect(f.offsetX).toBeGreaterThanOrEqual(8.5);
      expect(f.offsetX).toBeLessThan(58.5);
    }
  });

  it('a printed jig keeps its pieces on a new stock that fits it, and warns when the stock is off', () => {
    const old = { x: 23, y: 37, w: 300, h: 200 };
    const fit = gaugeFit(old, { corner: 'tr' });
    const ref = gridGauge(old, { corner: 'tr' });
    // New stock: other size, same top-right corner modulo 50.
    const fresh = { x: 23 + 300 - 180 + 100, y: 37 + 200 - 400 - 50, w: 180, h: 400 };
    const g = gridGauge(fresh, { corner: 'tr', fit });
    expect(g.warnings.filter((w) => w.includes('décalé'))).toEqual([]);
    expect(g.warnings.some((w) => w.includes('plus court en X'))).toBe(true);
    const shift = (p: { bbox: { minX: number; minY: number } }) => ({ x: p.bbox.minX, y: p.bbox.minY });
    const dx = g.holeColumnX! - ref.holeColumnX!;
    const dy = g.holeRowY! - ref.holeRowY!;
    expect(g.pieces.map((p) => p.name)).toEqual(ref.pieces.map((p) => p.name));
    g.pieces.forEach((p, k) => expect(shift(p)).toEqual({ x: shift(ref.pieces[k]!).x + dx, y: shift(ref.pieces[k]!).y + dy }));
    expect(gridGauge({ ...fresh, x: fresh.x + 7 }, { corner: 'tr', fit }).warnings.some((w) => w.includes('décalé du patron existant de 7 mm en X'))).toBe(true);
  });

  it('manual offset: holes at stock corner minus offset', () => {
    const g = gridGauge({ x: 112, y: 64, w: 200, h: 200 }, { fit: { offsetX: 12, offsetY: 14, armX: 150, armY: 150 } });
    expect([g.holeColumnX, g.holeRowY]).toEqual([100, 50]);
    expect(g.warnings).toEqual([]);
  });
});

describe('stock anchor', () => {
  const anchors: StockAnchor[] = [
    { corner: 'bl', x: 17, y: 33 },
    { corner: 'tr', x: 41, y: 9 },
  ];

  it('minimumStock puts the reference corner on the anchor lattice', () => {
    for (const a of anchors) {
      const r = minimumStock(one(260, 180), { anchor: a })!;
      expect(r).not.toBeNull();
      const c = corner(r.stock, a);
      expect([mod(c.x, 50), mod(c.y, 50)]).toEqual([a.x, a.y]);
    }
  });

  it('fillStock with an auto position keeps the corner on the anchor lattice', () => {
    for (const a of anchors) {
      const r = fillStock([{ part: rectanglePart(80, 60) }], { w: 330, h: 240 }, { anchor: a, partGap: 10 })!;
      const c = corner(r.stock, a);
      expect([mod(c.x, 50), mod(c.y, 50)]).toEqual([a.x, a.y]);
    }
  });

  it('layoutVariants: every proposition, no-screw one included, fits the jig', () => {
    const a = anchors[1]!;
    const vs = layoutVariants([{ part: rectanglePart(120, 90), quantity: 3 }], { anchor: a, partGap: 10, clampMargin: 20 });
    expect(vs.length).toBeGreaterThan(0);
    for (const v of vs) {
      const c = corner(v.result.stock, a);
      expect([mod(c.x, 50), mod(c.y, 50)]).toEqual([a.x, a.y]);
    }
  });
});
