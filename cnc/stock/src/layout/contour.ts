// Contour bottom-left fill on a raster (libnest2d-like, sampled): real shapes, gap kept by a conservative dilation.
import type { Contour } from '../geometry';
import { type Arrangement, type Arranger, effectiveGap, expandItems, normalized } from './arranger';
import { type Instance, type Part, instanceBBox, placedContours } from './part';

/** Bit rows: `words` Uint32 per row. */
interface Mask {
  w: number;
  h: number;
  words: number;
  bits: Uint32Array;
}

const newMask = (w: number, h: number): Mask => {
  const words = (w >> 5) + 2;
  return { w, h, words, bits: new Uint32Array(words * Math.max(h, 1)) };
};

function setRange(m: Mask, row: number, a: number, b: number): void {
  if (row < 0 || row >= m.h) return;
  const lo = Math.max(0, a);
  const hi = Math.min(m.w - 1, b);
  for (let x = lo; x <= hi; x++) m.bits[row * m.words + (x >> 5)]! |= 1 << (x & 31);
}

const getBit = (m: Mask, x: number, y: number): boolean => (m.bits[y * m.words + (x >> 5)]! & (1 << (x & 31))) !== 0;

/** Every cell the material touches: cell centres inside + cells crossed by an edge (exact per row). */
function rasterize(contours: Contour[], res: number, w: number, h: number): Mask {
  const m = newMask(w, h);
  for (let r = 0; r < h; r++) {
    const y = (r + 0.5) * res;
    const xs: number[] = [];
    for (const c of contours)
      for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
        const a = c[i]!;
        const b = c[j]!;
        if (a.y > y !== b.y > y) xs.push(((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x);
      }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) setRange(m, r, Math.ceil(xs[k]! / res - 0.5), Math.floor(xs[k + 1]! / res - 0.5));
  }
  for (const c of contours)
    for (let i = 0; i < c.length; i++) {
      const a = c[i]!;
      const b = c[(i + 1) % c.length]!;
      const r0 = Math.floor(Math.min(a.y, b.y) / res);
      const r1 = Math.floor(Math.max(a.y, b.y) / res);
      for (let r = r0; r <= r1; r++) {
        let xa = a.x;
        let xb = b.x;
        if (a.y !== b.y) {
          const t0 = Math.min(1, Math.max(0, (r * res - a.y) / (b.y - a.y)));
          const t1 = Math.min(1, Math.max(0, ((r + 1) * res - a.y) / (b.y - a.y)));
          xa = a.x + (b.x - a.x) * t0;
          xb = a.x + (b.x - a.x) * t1;
        }
        setRange(m, r, Math.floor(Math.min(xa, xb) / res), Math.floor(Math.max(xa, xb) / res));
      }
    }
  return m;
}

/** Half widths per row offset of the cells whose squares come closer than `gap` to a cell. */
function kernel(gap: number, res: number): number[] {
  if (!(gap > 0)) return [0];
  const ky = Math.ceil(gap / res - 1e-9);
  const out: number[] = [];
  for (let dj = -ky; dj <= ky; dj++) {
    const a = Math.max(Math.abs(dj) - 1, 0) * res;
    out.push(a < gap ? Math.ceil(Math.sqrt(gap * gap - a * a) / res - 1e-9) : -1);
  }
  return out;
}

/** Cells the kernel reaches on each side. */
const reachOf = (ker: number[]): number => Math.max((ker.length - 1) / 2, ...ker);

/** Raw mask dilated by the kernel; origin shifted by k = reachOf(ker) cells on each side. */
function dilate(m: Mask, ker: number[]): Mask {
  const ky = (ker.length - 1) / 2;
  const k = reachOf(ker);
  const d = newMask(m.w + 2 * k, m.h + 2 * k);
  for (let y = 0; y < m.h; y++) {
    let x = 0;
    while (x < m.w) {
      if (!getBit(m, x, y)) {
        x++;
        continue;
      }
      let e = x;
      while (e + 1 < m.w && getBit(m, e + 1, y)) e++;
      ker.forEach((kx, idx) => {
        if (kx >= 0) setRange(d, y + k + idx - ky, x + k - kx, e + k + kx);
      });
      x = e + 1;
    }
  }
  return d;
}

interface Shape {
  part: Part;
  rotation: number;
  minX: number;
  minY: number;
  wmm: number;
  hmm: number;
  raw: Mask;
  dil: Mask;
}

/** Mask rows of `m` OR-ed into / tested against `occ` at cell (px, py). */
function overlaps(occ: Mask, m: Mask, px: number, py: number): boolean {
  const base = px >> 5;
  const sh = px & 31;
  for (let v = 0; v < m.h; v++) {
    const oy = py + v;
    if (oy < 0 || oy >= occ.h) continue;
    const orow = oy * occ.words + base;
    const mrow = v * m.words;
    for (let k = 0; k < m.words - 1; k++) {
      const b = m.bits[mrow + k]!;
      if (b === 0) continue;
      if ((occ.bits[orow + k]! & (b << sh)) !== 0) return true;
      if (sh && (occ.bits[orow + k + 1]! & (b >>> (32 - sh))) !== 0) return true;
    }
  }
  return false;
}

function stamp(occ: Mask, m: Mask, px: number, py: number): void {
  const base = px >> 5;
  const sh = px & 31;
  for (let v = 0; v < m.h; v++) {
    const oy = py + v;
    if (oy < 0 || oy >= occ.h) continue;
    for (let k = 0; k < m.words - 1; k++) {
      const b = m.bits[v * m.words + k]!;
      if (b === 0) continue;
      occ.bits[oy * occ.words + base + k]! |= b << sh;
      if (sh) occ.bits[oy * occ.words + base + k + 1]! |= b >>> (32 - sh);
    }
  }
}

function shapeOf(part: Part, rotation: number, res: number, ker: number[]): Shape {
  const b = instanceBBox({ part, x: 0, y: 0, rotation });
  const inst: Instance = { part, rotation, x: -b.minX, y: -b.minY };
  const wmm = b.maxX - b.minX;
  const hmm = b.maxY - b.minY;
  const raw = rasterize(placedContours(inst), res, Math.floor(wmm / res) + 1, Math.floor(hmm / res) + 1);
  return { part, rotation, minX: b.minX, minY: b.minY, wmm, hmm, raw, dil: dilate(raw, ker) };
}

/** Bottom-left fill in a strip `stripCells` wide; null when a shape is wider than the strip. */
function fill(order: Shape[][], stripCells: number, maxHCells: number, pad: number, res: number): Instance[] | null {
  const occ = newMask(stripCells + 2 * pad, maxHCells + 2 * pad);
  const out: Instance[] = [];
  let maxX = 0;
  let maxY = 0;
  let top = 0;
  for (const options of order) {
    let best: { s: Shape; px: number; py: number; score: number } | null = null;
    for (const s of options) {
      const span = stripCells - s.raw.w;
      if (span < 0) continue;
      const limit = Math.min(maxHCells - s.raw.h, top + pad);
      let found: { px: number; py: number } | null = null;
      for (let py = 0; py <= limit && !found; py++)
        for (let px = 0; px <= span; px++)
          if (!overlaps(occ, s.dil, px, py)) {
            found = { px, py };
            break;
          }
      if (!found) continue;
      const score = Math.max(maxX, found.px * res + s.wmm) * Math.max(maxY, found.py * res + s.hmm);
      if (!best || score < best.score - 1e-9 || (Math.abs(score - best.score) <= 1e-9 && found.py < best.py)) best = { s, ...found, score };
    }
    if (!best) return null;
    stamp(occ, best.s.raw, best.px + pad, best.py + pad);
    maxX = Math.max(maxX, best.px * res + best.s.wmm);
    maxY = Math.max(maxY, best.py * res + best.s.hmm);
    top = Math.max(top, best.py + best.s.raw.h);
    out.push({ part: best.s.part, rotation: best.s.rotation, x: best.px * res - best.s.minX, y: best.py * res - best.s.minY });
  }
  return out;
}

export interface ContourArrangeOptions {
  /** Strip widths tried between the narrowest part and all parts in one row. */
  widthSamples?: number;
}

/** One bottom-left fill per strip width; parts largest first, best rotation per part by pile bbox. */
export function contourArrange(items: Parameters<Arranger['arrange']>[0], c: Parameters<Arranger['arrange']>[1], o: ContourArrangeOptions = {}): Arrangement[] {
  const gap = effectiveGap(c);
  const res = c.resolution ?? 2;
  const rotations = c.rotations?.length ? c.rotations : [0, 90, 180, 270];
  const copies = expandItems(items);
  if (!copies.length) return [];
  const ker = kernel(gap, res);
  const pad = reachOf(ker);
  const shapes = new Map<string, Shape[]>();
  for (const p of copies) if (!shapes.has(p.id)) shapes.set(p.id, rotations.map((r) => shapeOf(p, r, res, ker)));
  const order = copies.map((p) => shapes.get(p.id)!).sort((a, b) => b[0]!.wmm * b[0]!.hmm - a[0]!.wmm * a[0]!.hmm);
  const narrow = (s: Shape[]): number => Math.min(...s.map((x) => x.raw.w));
  const wMin = Math.max(...order.map(narrow));
  const box = c.container;
  // Raw masks overshoot the shape by up to one cell, hence the cells of slack.
  const wBox = box ? Math.floor(box.w / res) + 1 : Infinity;
  const wMax = Math.min(wBox, order.reduce((a, s) => a + narrow(s), 0) + (order.length - 1) * Math.ceil(gap / res));
  const hMax = Math.min(box ? Math.floor(box.h / res) + 1 : Infinity, order.reduce((a, s) => a + Math.max(...s.map((x) => x.raw.h)), 0) + order.length * (Math.ceil(gap / res) + 2));
  if (wMin > wMax) return [];
  const n = Math.max(1, o.widthSamples ?? 16);
  const widths = new Set<number>();
  for (let k = 0; k < n; k++) widths.add(Math.round(wMin + ((wMax - wMin) * k) / Math.max(1, n - 1)));
  const out: Arrangement[] = [];
  for (const W of widths) {
    const inst = fill(order, W, hMax, pad, res);
    if (inst) out.push(normalized('contour', inst));
  }
  return out;
}

export const contourArranger: Arranger = { id: 'contour', arrange: (items, c) => contourArrange(items, c) };
