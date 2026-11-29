import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { type GaugePiece, type Mesh, type Rect, extrude, freeGauge, gauge3mf, gridGauge, pieceMesh, pieceStl, pointInContour, toStl, triangleCount } from '../src';

const stock: Rect = { x: -10, y: 30, w: 620, h: 240 };
const fitsPrinter = (p: GaugePiece): boolean => {
  const w = p.bbox.maxX - p.bbox.minX;
  const h = p.bbox.maxY - p.bbox.minY;
  return w <= 256 + 1e-6 && h <= 256 + 1e-6;
};
const strictlyInside = (r: Rect, x: number, y: number): boolean => x > r.x + 1e-6 && x < r.x + r.w - 1e-6 && y > r.y + 1e-6 && y < r.y + r.h - 1e-6;

/** Every directed edge appears once and its reverse once: closed, consistently oriented. */
function watertight(m: Mesh): boolean {
  const key = (i: number): string => [0, 1, 2].map((k) => m.positions[3 * i + k]!.toFixed(5)).join(',');
  const edges = new Map<string, number>();
  for (let t = 0; t < m.indices.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const e = `${key(m.indices[t + k]!)}>${key(m.indices[t + ((k + 1) % 3)]!)}`;
      edges.set(e, (edges.get(e) ?? 0) + 1);
    }
  for (const [e, n] of edges) {
    const [a, b] = e.split('>');
    if (n !== 1 || edges.get(`${b}>${a}`) !== 1) return false;
  }
  return true;
}

function volume(m: Mesh): number {
  let v = 0;
  for (let t = 0; t < m.indices.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => m.indices[t + k]! * 3).map((i) => [m.positions[i]!, m.positions[i + 1]!, m.positions[i + 2]!]) as number[][];
    v += (a![0]! * (b![1]! * c![2]! - b![2]! * c![1]!) - a![1]! * (b![0]! * c![2]! - b![2]! * c![0]!) + a![2]! * (b![0]! * c![1]! - b![1]! * c![0]!)) / 6;
  }
  return v;
}

describe('gridGauge', () => {
  it('L: pieces outside the stock, printable, ≥ 2 screws each, holes on the grid', () => {
    const g = gridGauge(stock);
    // Left arm: corner piece reaches y 225, the tail (one screw) is dropped.
    expect(g.warnings).toEqual(['Bras X : fin de bras raccourcie (1 vis sur le dernier morceau).']);
    expect(g.pieces.length).toBeGreaterThanOrEqual(3);
    for (const p of g.pieces) {
      expect(fitsPrinter(p)).toBe(true);
      expect(p.holes.length).toBeGreaterThanOrEqual(2);
      for (const v of p.outline) expect(strictlyInside(stock, v.x, v.y)).toBe(false);
      for (const h of p.holes) {
        expect(h.x / 50).toBeCloseTo(Math.round(h.x / 50), 9);
        expect(h.y / 50).toBeCloseTo(Math.round(h.y / 50), 9);
        expect(pointInContour(h, p.outline)).toBe(true);
        expect(h.d).toBe(6.1);
      }
    }
    // Column -50: band to x = -10 is 40 mm (≥ 5.5 + 3); row 0: 30 mm.
    expect(g.holeColumnX).toBe(-50);
    expect(g.holeRowY).toBe(0);
  });

  it('skips to the next column when the band is too thin', () => {
    const g = gridGauge({ x: 5, y: 5, w: 300, h: 200 });
    expect(g.holeColumnX).toBe(-50);
    expect(g.holeRowY).toBe(-50);
  });

  it('twoStops: two printable stops with ≥ 2 screws', () => {
    const g = gridGauge(stock, { style: 'twoStops' });
    expect(g.pieces).toHaveLength(2);
    for (const p of g.pieces) {
      expect(fitsPrinter(p)).toBe(true);
      expect(p.holes.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('cuts the corner relief circle from every piece, both styles', () => {
    for (const style of ['L', 'twoStops'] as const) {
      const g = gridGauge(stock, { style, cornerRelief: 10 });
      for (const p of g.pieces) {
        for (const v of p.outline) expect(Math.hypot(v.x - stock.x, v.y - stock.y)).toBeGreaterThanOrEqual(5 - 1e-6);
      }
    }
  });

  it('top-right corner is mirrored', () => {
    const g = gridGauge(stock, { corner: 'tr' });
    expect(g.pieces[0]!.bbox.maxX).toBeGreaterThan(stock.x + stock.w);
    expect(g.pieces[0]!.bbox.maxY).toBeGreaterThan(stock.y + stock.h);
    for (const p of g.pieces) {
      for (const v of p.outline) expect(strictlyInside(stock, v.x, v.y)).toBe(false);
      for (const h of p.holes) expect(h.x >= stock.x + stock.w || h.y >= stock.y + stock.h).toBe(true);
    }
    expect(g.holeColumnX).toBeGreaterThanOrEqual(stock.x + stock.w);
  });

  it('free gauge: screwless L at reference + offset', () => {
    const g = freeGauge({ x: 100, y: 50 }, { offset: { x: 12.5, y: 22.5 } });
    expect(g.pieces).toHaveLength(1);
    expect(g.pieces[0]!.holes).toEqual([]);
    expect(g.pieces[0]!.bbox.minX).toBeCloseTo(92.5, 9);
    expect(fitsPrinter(g.pieces[0]!)).toBe(true);
  });
});

describe('mesh', () => {
  const bar: GaugePiece = {
    name: 'bar',
    outline: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 20 },
      { x: 0, y: 20 },
    ],
    holes: [25, 75].map((x) => ({ x, y: 10, d: 6.1, counterbore: { d: 11, depth: 6.5 } })),
    bbox: { minX: 0, minY: 0, maxX: 100, maxY: 20 },
  };

  it('triangle count, watertight, volume', () => {
    const m = pieceMesh(bar, 12);
    // Walls 4·2, per hole 48·2 (through) + 48·2 (counterbore) + 48·2 (floor); faces V + 2H − 2 each.
    expect(triangleCount(m)).toBe(8 + 2 * 288 + 2 * (4 + 96 + 2));
    expect(watertight(m)).toBe(true);
    const poly = (r: number): number => (48 / 2) * r * r * Math.sin((2 * Math.PI) / 48);
    const expected = 100 * 20 * 12 - 2 * (poly(3.05) * 5.5 + poly(5.5) * 6.5);
    expect(volume(m)).toBeCloseTo(expected, 3);
    const stl = pieceStl(bar, 12);
    expect(stl.length).toBe(84 + 50 * triangleCount(m));
    expect(new DataView(stl.buffer).getUint32(80, true)).toBe(triangleCount(m));
  });

  it('real L corner piece is watertight', () => {
    for (const p of gridGauge(stock).pieces) {
      const m = pieceMesh(p);
      expect(watertight(m)).toBe(true);
      expect(volume(m)).toBeGreaterThan(0);
    }
    expect(watertight(extrude({ outline: bar.outline, holes: [{ x: 50, y: 10, d: 5 }] }, 3))).toBe(true);
    expect(toStl(extrude({ outline: bar.outline, holes: [] }, 3)).length).toBe(84 + 50 * 12);
  });

  it('3MF package', () => {
    const pieces = gridGauge(stock).pieces;
    const files = unzipSync(gauge3mf(pieces));
    expect(Object.keys(files).sort()).toEqual(['3D/3dmodel.model', '[Content_Types].xml', '_rels/.rels']);
    const model = strFromU8(files['3D/3dmodel.model']!);
    expect(model.match(/<object /g)).toHaveLength(pieces.length);
    expect(model).toContain('unit="millimeter"');
  });
});
