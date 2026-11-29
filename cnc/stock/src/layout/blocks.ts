// Guillotine block packing of identical part bboxes: exact DP on raster points, orientations mixed per block.
import { type ArrangeConstraints, type ArrangeItem, type Arrangement, type Arranger, effectiveGap, normalized } from './arranger';
import { type Instance, type Part, instanceBBox } from './part';

interface Orient {
  rotation: number;
  w: number;
  h: number;
  minX: number;
  minY: number;
}

/** Placed bbox min corner (container frame) and orientation index. */
interface Slot {
  o: number;
  x: number;
  y: number;
}

export interface BlockPacking {
  orients: Orient[];
  /** Max copies, slots sorted by y then x. */
  slots: Slot[];
}

const EPS = 1e-6;
/** DP work cap (cells × splits); above it, split points are pure one-orientation multiples. */
const MAX_WORK = 2e7;

/** Sums of `sizes` (any mix) up to `max`, ascending, no 0. */
function rasterPoints(sizes: number[], max: number, pure: boolean): number[] {
  const set = new Set<number>();
  if (pure) {
    for (const s of sizes) for (let k = 1; k * s <= max + EPS; k++) set.add(+(k * s).toFixed(6));
  } else {
    const queue = [0];
    const seen = new Set<number>([0]);
    while (queue.length) {
      const v = queue.pop()!;
      for (const s of sizes) {
        const n = +(v + s).toFixed(6);
        if (n > max + EPS || seen.has(n)) continue;
        seen.add(n);
        set.add(n);
        queue.push(n);
        if (seen.size > 5000) return rasterPoints(sizes, max, true);
      }
    }
  }
  return [...set].sort((a, b) => a - b);
}

/** Largest index with pts[i] ≤ v, -1 when none. */
function floorIndex(pts: number[], v: number): number {
  let lo = 0;
  let hi = pts.length - 1;
  let r = -1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (pts[m]! <= v + EPS) {
      r = m;
      lo = m + 1;
    } else hi = m - 1;
  }
  return r;
}

interface Table {
  X: number[];
  Y: number[];
  f: Int32Array;
  /** 0 leaf (arg = orientation), 1 vertical split (arg = X index), 2 horizontal split (arg = Y index). */
  kind: Uint8Array;
  arg: Int32Array;
}

/** Guillotine DP over every (width, height) raster pair up to (Wx, Hy), sizes include the gap. */
function solve(ow: number[], oh: number[], Wx: number, Hy: number): Table {
  let X = rasterPoints(ow, Wx, false);
  let Y = rasterPoints(oh, Hy, false);
  if (X.length * Y.length * (X.length + Y.length) > 2 * MAX_WORK) {
    X = rasterPoints(ow, Wx, true);
    Y = rasterPoints(oh, Hy, true);
  }
  const nx = X.length;
  const ny = Y.length;
  const f = new Int32Array(nx * ny);
  const kind = new Uint8Array(nx * ny);
  const arg = new Int32Array(nx * ny);
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const w = X[i]!;
      const h = Y[j]!;
      let best = 0;
      let bk = 0;
      let ba = 0;
      for (let o = 0; o < ow.length; o++) {
        const n = Math.floor(w / ow[o]! + EPS) * Math.floor(h / oh[o]! + EPS);
        if (n > best) {
          best = n;
          ba = o;
        }
      }
      for (let k = 0; k < i && X[k]! <= w / 2 + EPS; k++) {
        const r = floorIndex(X, w - X[k]!);
        const n = f[k * ny + j]! + (r >= 0 ? f[r * ny + j]! : 0);
        if (n > best) {
          best = n;
          bk = 1;
          ba = k;
        }
      }
      for (let k = 0; k < j && Y[k]! <= h / 2 + EPS; k++) {
        const r = floorIndex(Y, h - Y[k]!);
        const n = f[i * ny + k]! + (r >= 0 ? f[i * ny + r]! : 0);
        if (n > best) {
          best = n;
          bk = 2;
          ba = k;
        }
      }
      f[i * ny + j] = best;
      kind[i * ny + j] = bk;
      arg[i * ny + j] = ba;
    }
  return { X, Y, f, kind, arg };
}

function slotsOf(t: Table, ow: number[], oh: number[], i: number, j: number, x: number, y: number, out: Slot[]): void {
  if (i < 0 || j < 0) return;
  const ny = t.Y.length;
  const c = i * ny + j;
  if (t.f[c] === 0) return;
  const a = t.arg[c]!;
  if (t.kind[c] === 0) {
    const cx = Math.floor(t.X[i]! / ow[a]! + EPS);
    const cy = Math.floor(t.Y[j]! / oh[a]! + EPS);
    for (let v = 0; v < cy; v++) for (let u = 0; u < cx; u++) out.push({ o: a, x: x + u * ow[a]!, y: y + v * oh[a]! });
  } else if (t.kind[c] === 1) {
    slotsOf(t, ow, oh, a, j, x, y, out);
    slotsOf(t, ow, oh, floorIndex(t.X, t.X[i]! - t.X[a]!), j, x + t.X[a]!, y, out);
  } else {
    slotsOf(t, ow, oh, i, a, x, y, out);
    slotsOf(t, ow, oh, i, floorIndex(t.Y, t.Y[j]! - t.Y[a]!), x, y + t.Y[a]!, out);
  }
}

function orientsOf(part: Part, rotations: number[]): Orient[] {
  const out: Orient[] = [];
  for (const r of rotations) {
    const b = instanceBBox({ part, x: 0, y: 0, rotation: r });
    const o = { rotation: r, w: b.maxX - b.minX, h: b.maxY - b.minY, minX: b.minX, minY: b.minY };
    if (!out.some((p) => Math.abs(p.w - o.w) < EPS && Math.abs(p.h - o.h) < EPS)) out.push(o);
  }
  return out;
}

const cache = new Map<string, BlockPacking>();

/** Most copies of `part` (bbox packing, gap kept) in a w × h container. */
export function blockPacking(part: Part, w: number, h: number, gap: number, rotations: number[] = [0, 90]): BlockPacking {
  const orients = orientsOf(part, rotations);
  // Keyed on the real bbox sizes: a resized part with the same id never hits.
  const key = `${orients.map((o) => `${o.rotation}:${o.w}:${o.h}:${o.minX}:${o.minY}`).join('|')}|${gap}|${w}|${h}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const ow = orients.map((o) => o.w + gap);
  const oh = orients.map((o) => o.h + gap);
  let slots: Slot[] = [];
  if (w > 0 && h > 0) {
    const t = solve(ow, oh, w + gap, h + gap);
    slotsOf(t, ow, oh, floorIndex(t.X, w + gap), floorIndex(t.Y, h + gap), 0, 0, slots);
    slots = slots.sort((a, b) => a.y - b.y || a.x - b.x);
  }
  const r = { orients, slots };
  if (cache.size > 64) cache.clear();
  cache.set(key, r);
  return r;
}

/**
 * Packings that keep free lanes (≥ `lane` mm between parts) for screws: centre row, centre column, cross
 * (mirrored, so the lane sits on the layout centre), and the best off-centre row / column split.
 */
export function lanePackings(part: Part, w: number, h: number, gap: number, lane: number, rotations: number[] = [0, 90]): BlockPacking[] {
  const orients = orientsOf(part, rotations);
  if (!(w > 0 && h > 0)) return [];
  const ow = orients.map((o) => o.w + gap);
  const oh = orients.map((o) => o.h + gap);
  const t = solve(ow, oh, w + gap, h + gap);
  const ny = t.Y.length;
  const extra = Math.max(0, lane - gap);
  const fill = (cw: number, ch: number): Slot[] => {
    const out: Slot[] = [];
    slotsOf(t, ow, oh, floorIndex(t.X, cw), floorIndex(t.Y, ch), 0, 0, out);
    return out;
  };
  const sizeOf = (s: Slot) => orients[s.o]!;
  const mirror = (slots: Slot[], mx: boolean, my: boolean): Slot[] =>
    slots.map((s) => ({ o: s.o, x: mx ? w - s.x - sizeOf(s).w : s.x, y: my ? h - s.y - sizeOf(s).h : s.y }));
  const hh = (h + gap - extra) / 2;
  const hw = (w + gap - extra) / 2;
  const out: Slot[][] = [];
  const bottom = fill(w + gap, hh);
  out.push([...bottom, ...mirror(bottom, false, true)]);
  const left = fill(hw, h + gap);
  out.push([...left, ...mirror(left, true, false)]);
  const corner = fill(hw, hh);
  out.push([...corner, ...mirror(corner, true, false), ...mirror(corner, false, true), ...mirror(corner, true, true)]);
  // Off-centre splits: best bottom height / left width.
  const I = floorIndex(t.X, w + gap);
  const J = floorIndex(t.Y, h + gap);
  let bestH = { n: -1, j: -1 };
  for (let j = 0; j <= J; j++) {
    const r = floorIndex(t.Y, h + gap - t.Y[j]! - extra);
    const n = (I >= 0 ? t.f[I * ny + j]! : 0) + (I >= 0 && r >= 0 ? t.f[I * ny + r]! : 0);
    if (n > bestH.n) bestH = { n, j };
  }
  if (bestH.j >= 0) {
    const a: Slot[] = [];
    slotsOf(t, ow, oh, I, bestH.j, 0, 0, a);
    slotsOf(t, ow, oh, I, floorIndex(t.Y, h + gap - t.Y[bestH.j]! - extra), 0, t.Y[bestH.j]! + extra, a);
    out.push(a);
  }
  let bestW = { n: -1, i: -1 };
  for (let i = 0; i <= I; i++) {
    const r = floorIndex(t.X, w + gap - t.X[i]! - extra);
    const n = (J >= 0 ? t.f[i * ny + J]! : 0) + (J >= 0 && r >= 0 ? t.f[r * ny + J]! : 0);
    if (n > bestW.n) bestW = { n, i };
  }
  if (bestW.i >= 0) {
    const a: Slot[] = [];
    slotsOf(t, ow, oh, bestW.i, J, 0, 0, a);
    slotsOf(t, ow, oh, floorIndex(t.X, w + gap - t.X[bestW.i]! - extra), J, t.X[bestW.i]! + extra, 0, a);
    out.push(a);
  }
  return out.filter((s) => s.length > 0).map((slots) => ({ orients, slots: slots.sort((a, b) => a.y - b.y || a.x - b.x) }));
}

/** First n slots of a packing as an arrangement (none when it holds fewer). */
export function packingArrangement(part: Part, p: BlockPacking, n: number): Arrangement | null {
  return p.slots.length >= n && n > 0 ? normalized('blocks', toInstances(part, p, n)) : null;
}

const toInstances = (part: Part, p: BlockPacking, n: number): Instance[] =>
  p.slots.slice(0, n).map((s) => {
    const o = p.orients[s.o]!;
    return { part, rotation: o.rotation, x: s.x - o.minX, y: s.y - o.minY };
  });

/** Ways to keep n of the max slots: drop the last / first ones, or those on the centre row, column or cross (room for screws). */
function truncations(p: BlockPacking, n: number, box: { w: number; h: number }): BlockPacking[] {
  if (n >= p.slots.length) return [p];
  const centre = (s: Slot) => {
    const o = p.orients[s.o]!;
    return { dx: Math.abs(s.x + o.w / 2 - box.w / 2), dy: Math.abs(s.y + o.h / 2 - box.h / 2) };
  };
  const keep = (score: (s: Slot, k: number) => number) =>
    p.slots
      .map((s, k) => ({ s, k, v: score(s, k) }))
      .sort((a, b) => b.v - a.v || a.k - b.k)
      .slice(0, n)
      .sort((a, b) => a.k - b.k)
      .map((x) => x.s);
  const lists = [
    p.slots.slice(0, n),
    p.slots.slice(p.slots.length - n),
    keep((s) => centre(s).dy),
    keep((s) => centre(s).dx),
    keep((s) => Math.min(centre(s).dx, centre(s).dy)),
  ];
  return lists.map((slots) => ({ orients: p.orients, slots }));
}

/** Candidates for n copies of one part; with a container, the max packing cut to n (none when n does not fit). */
export function blocksArrange(items: ArrangeItem[], c: ArrangeConstraints): Arrangement[] {
  const list = items.filter((it) => Math.floor(it.quantity) > 0);
  if (list.length === 0 || new Set(list.map((it) => it.part.id)).size > 1) return [];
  const part = list[0]!.part;
  const n = list.reduce((a, it) => a + Math.floor(it.quantity), 0);
  const gap = effectiveGap(c);
  const rotations = c.rotations?.length ? c.rotations : [0, 90];
  if (c.container) {
    const p = blockPacking(part, c.container.w, c.container.h, gap, rotations);
    if (p.slots.length < n) return [];
    return truncations(p, n, c.container).map((sub) => normalized('blocks', toInstances(part, sub, n)));
  }
  // No container: smallest boxes holding n, one per raster width.
  const orients = orientsOf(part, rotations);
  const ow = orients.map((o) => o.w + gap);
  const oh = orients.map((o) => o.h + gap);
  const side = (Math.ceil(Math.sqrt(n)) + 1) * Math.max(...ow, ...oh);
  const t = solve(ow, oh, side, side);
  const ny = t.Y.length;
  const found: { i: number; j: number; area: number }[] = [];
  for (let i = 0; i < t.X.length; i++)
    for (let j = 0; j < ny; j++)
      if (t.f[i * ny + j]! >= n) {
        found.push({ i, j, area: (t.X[i]! - gap) * (t.Y[j]! - gap) });
        break;
      }
  return found
    .sort((a, b) => a.area - b.area)
    .slice(0, 6)
    .map(({ i, j }) => {
      const slots: Slot[] = [];
      slotsOf(t, ow, oh, i, j, 0, 0, slots);
      const p = { orients, slots: slots.sort((a, b) => a.y - b.y || a.x - b.x) };
      return normalized('blocks', toInstances(part, p, n));
    });
}

export const blocksArranger: Arranger = { id: 'blocks', arrange: blocksArrange };
