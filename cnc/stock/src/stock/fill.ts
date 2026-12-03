// Fill a given stock: as many parts as fit, placed on the grid with valid screws (or inside clamp margins without grid).
import { type Contour, type Rect, type Vec2, pointInContour, signedArea } from '../geometry';
import {
  type ArrangeConstraints,
  type ArrangeItem,
  type Arrangement,
  type BlockPacking,
  type Instance,
  type Part,
  DEFAULT_ARRANGER,
  arrange,
  instanceBBox,
  lanePackings,
  effectiveGap,
  normalized,
  packingArrangement,
  translateInstances,
} from '../layout';
import {
  type ResolvedStockOptions,
  type Screw,
  type StockOptions,
  type Violation,
  checkerFor,
  outerContours,
  partEdge,
  resolveStockOptions,
  rulesScore,
  screwClearance,
  anchorBottom,
  anchorLeft,
  screwReach,
  screwsInside,
  stockInRect,
  toolBand,
  validHoles,
} from './index';
import type { ScrewChecker } from './screws';

export interface FillItem {
  part: Part;
  /** Higher fills first; ties keep the input order. */
  priority?: number;
  /** Max copies of this part; unset = no cap. */
  quantity?: number;
}

/** Stock size (fixed orientation) and optional position in the grid frame. */
export interface FillStock {
  w: number;
  h: number;
  x?: number;
  y?: number;
}

export interface FillOptions extends ArrangeConstraints, StockOptions {
  arranger?: string;
  /** false = no bed grid: parts inside the stock minus clampMargin. */
  grid?: boolean;
  clampMargin?: number;
  /** Search the stock offset vs the grid; default true when stock x / y are not given. */
  optimizeStockPosition?: boolean;
  /** Offset step used while counting; the winner is refined with `step`. */
  coarseStep?: number;
  /** Arrangements tried per count. */
  candidates?: number;
  /** Hard cap on the total count. */
  maxCount?: number;
}

export interface FillResult {
  /** Grid frame (or the user's frame without grid). */
  instances: Instance[];
  count: number;
  /** Copies per part id. */
  counts: Record<string, number>;
  arranger: string;
  stock: Rect;
  screws: Screw[];
  violations: Violation[];
  /** Area bound on the count (see fillUpperBound). */
  upperBound: number;
}

const EPS = 1e-6;

/** Even-odd material area of a part. */
function partArea(p: Part): number {
  let a = 0;
  p.contours.forEach((c: Contour, i) => {
    const depth = p.contours.filter((o, j) => j !== i && c.length > 0 && pointInContour(c[0]!, o)).length;
    a += (depth % 2 === 0 ? 1 : -1) * Math.abs(signedArea(c));
  });
  return Math.max(a, EPS);
}

/** Raw part bbox → stock edge: edge margin (grid) or clamp margin, + tool band. */
const fillMargin = (o: ResolvedStockOptions, opts: FillOptions): number => (opts.grid !== false ? partEdge(o) : (opts.clampMargin ?? 20) + toolBand(o));

/** True when the part is one axis-aligned rectangle (its bbox). */
function isRectangle(p: Part): boolean {
  if (p.contours.length !== 1) return false;
  const b = instanceBBox({ part: p, x: 0, y: 0, rotation: 0 });
  return Math.abs(partArea(p) - (b.maxX - b.minX) * (b.maxY - b.minY)) < 1e-6 * Math.max(1, partArea(p));
}

/**
 * Area bound on how many copies fit: usable area (stock minus margins, + G) over each part's area, with G = max(gap, T).
 * Rectangles count (a + G)(b + G) (exact for bbox packings); other contours count area + π(G/2)² (always valid, looser).
 */
export function fillUpperBound(items: FillItem[], stock: FillStock, opts: FillOptions = {}): number {
  const o = resolveStockOptions(opts);
  const margin = fillMargin(o, opts);
  const T = toolBand(o);
  const raw = Math.max(0, opts.partGap ?? 20);
  const g = effectiveGap({ partGap: raw, toolDiameter: T });
  const w = stock.w - 2 * margin;
  const h = stock.h - 2 * margin;
  if (!(w > 0 && h > 0)) return 0;
  const rotations = opts.rotations?.length ? opts.rotations : [0, 90];
  const list = items.flatMap((it) => {
    const fits = rotations.some((r) => {
      const b = instanceBBox({ part: it.part, x: 0, y: 0, rotation: r });
      return b.maxX - b.minX <= w + EPS && b.maxY - b.minY <= h + EPS;
    });
    if (!fits || (it.quantity ?? 1) <= 0) return [];
    const b = instanceBBox({ part: it.part, x: 0, y: 0, rotation: 0 });
    const e = isRectangle(it.part) ? (b.maxX - b.minX + g) * (b.maxY - b.minY + g) : partArea(it.part) + (Math.PI * g * g) / 4;
    return [{ e, q: it.quantity ?? Infinity }];
  });
  let rem = (w + g) * (h + g);
  let n = 0;
  for (const { e, q } of list.sort((a, b) => a.e - b.e)) {
    const k = Math.min(q, Math.floor(rem / e + EPS));
    n += k;
    rem -= k * e;
  }
  return Math.min(n, opts.maxCount ?? 500);
}

/** Whole arrangement turned 90° CCW, back at the origin. */
function turned(a: Arrangement): Arrangement {
  return normalized(a.arranger, a.instances.map((i) => ({ ...i, rotation: (((i.rotation + 90) % 360) + 360) % 360, x: -i.y, y: i.x })));
}

interface Placement {
  /** Layout (bbox min at the origin) translation. */
  t: Vec2;
  stock: Rect;
  score: number;
  total: number;
}

interface Window {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** Stock edge positions where a hole column enters or leaves (free), or the fixed position modulo the pitch. */
function edgeCandidates(lo: number, hi: number, size: number, pitch: number, reach: number, fixed: number | undefined): number[] {
  if (lo > hi + EPS) return [];
  if (fixed !== undefined) {
    const out: number[] = [];
    for (let k = Math.ceil((lo - fixed) / pitch - EPS); k <= Math.floor((hi - fixed) / pitch + EPS); k++) out.push(fixed + k * pitch);
    return out;
  }
  // Edges, centred on the layout, centred on a grid line.
  const out = new Set<number>([lo, hi, +((lo + hi) / 2).toFixed(9)]);
  for (let i = Math.ceil((lo + size / 2) / pitch - EPS); i <= Math.floor((hi + size / 2) / pitch + EPS); i++) out.add(+(i * pitch - size / 2).toFixed(9));
  for (let i = Math.ceil((lo + reach) / pitch - EPS); i <= Math.floor((hi + size - reach) / pitch + EPS); i++)
    for (const v of [i * pitch - reach, i * pitch + reach - size]) if (v >= lo - EPS && v <= hi + EPS) out.add(+v.toFixed(9));
  return [...out];
}

/** Offsets on the step lattice of [a, b), plus the one putting the layout centre on a grid line. */
function offsets(a: number, b: number, step: number, size: number, pitch: number): number[] {
  const out: number[] = [];
  for (let v = a; v < b - EPS; v += step) out.push(v);
  const c = (((-size / 2) % pitch) + pitch) % pitch;
  for (const v of [c - pitch, c, c + pitch]) if (v >= a - EPS && v < b - EPS && !out.some((x) => Math.abs(x - v) < EPS)) out.push(v);
  return out;
}

/** Layout offsets in the window × stock positions; first valid one, or the best (min quadrant, then total). */
function placeOnGrid(a: Arrangement, checker: ScrewChecker, S: FillStock, fixed: Partial<Vec2>, o: ResolvedStockOptions, step: number, win: Window, firstOnly: boolean): Placement | null {
  const W = a.bbox.maxX;
  const H = a.bbox.maxY;
  const e = partEdge(o);
  const reach = screwReach(o);
  const an = o.anchor;
  // Existing jig: stock x / y on the lattice its corner allows.
  const lx = fixed.x ?? (an ? (anchorLeft(an) ? an.x : an.x - S.w) : undefined);
  const ly = fixed.y ?? (an ? (anchorBottom(an) ? an.y : an.y - S.h) : undefined);
  let best: Placement | null = null;
  for (const ox of offsets(win.x0, win.x1, step, W, o.pitchX)) {
    const xs = edgeCandidates(ox + W + e - S.w, ox - e, S.w, o.pitchX, reach, lx);
    if (!xs.length) continue;
    for (const oy of offsets(win.y0, win.y1, step, H, o.pitchY)) {
      const ys = edgeCandidates(oy + H + e - S.h, oy - e, S.h, o.pitchY, reach, ly);
      if (!ys.length) continue;
      const t = { x: ox, y: oy };
      const valid = validHoles(checker, t, Math.min(...xs) + reach, Math.max(...xs) + S.w - reach, Math.min(...ys) + reach, Math.max(...ys) + S.h - reach, o);
      if (valid.length < o.minTotal) continue;
      for (const x of xs)
        for (const y of ys) {
          const stock = { x, y, w: S.w, h: S.h };
          const inside = screwsInside(valid, stock, reach);
          const score = rulesScore(stock, inside, o);
          if (score < 0) continue;
          if (!best || score > best.score || (score === best.score && inside.length > best.total)) best = { t, stock, score, total: inside.length };
          if (firstOnly) return best;
        }
    }
  }
  return best;
}

/** Moves stock + layout by whole pitches: onto the fixed position, or stock offset in [0, pitch). */
function snapToGrid(p: Placement, fixed: Partial<Vec2>, o: ResolvedStockOptions): Placement {
  const dx = fixed.x !== undefined ? fixed.x - p.stock.x : -Math.floor(p.stock.x / o.pitchX + EPS) * o.pitchX;
  const dy = fixed.y !== undefined ? fixed.y - p.stock.y : -Math.floor(p.stock.y / o.pitchY + EPS) * o.pitchY;
  return { ...p, t: { x: p.t.x + dx, y: p.t.y + dy }, stock: { ...p.stock, x: p.stock.x + dx, y: p.stock.y + dy } };
}

interface Fit {
  arrangement: Arrangement;
  placement: Placement | null;
}

/** Most copies (by priority, greedy) that fit the stock with valid screws; null when not even one fits. */
export function fillStock(items: FillItem[], stock: FillStock, opts: FillOptions = {}): FillResult | null {
  const o = resolveStockOptions(opts);
  const grid = opts.grid !== false;
  const margin = fillMargin(o, opts);
  const availW = stock.w - 2 * margin;
  const availH = stock.h - 2 * margin;
  if (!(availW > 0 && availH > 0) || (grid && !(o.pitchX > 0 && o.pitchY > 0 && o.step > 0))) return null;
  const optimize = opts.optimizeStockPosition ?? (stock.x === undefined && stock.y === undefined);
  const fixed: Partial<Vec2> = optimize ? {} : { x: stock.x ?? 0, y: stock.y ?? 0 };
  const coarse = Math.max(o.step, opts.coarseStep ?? 5);
  const fullWin: Window = { x0: 0, x1: o.pitchX, y0: 0, y1: o.pitchY };
  const constraints: ArrangeConstraints = { partGap: opts.partGap, rotations: opts.rotations, resolution: opts.resolution, container: { w: availW, h: availH }, toolDiameter: o.toolDiameter };
  const nCand = Math.max(1, opts.candidates ?? 6);
  const maxCount = opts.maxCount ?? 500;

  const useBlocks = (opts.arranger ?? DEFAULT_ARRANGER) === DEFAULT_ARRANGER || opts.arranger === 'blocks';
  const lanes = new Map<Part, BlockPacking[]>();
  const laneCandidates = (list: ArrangeItem[]): Arrangement[] => {
    if (!useBlocks || list.length !== 1) return [];
    const { part, quantity } = list[0]!;
    let ps = lanes.get(part);
    if (!ps) lanes.set(part, (ps = lanePackings(part, availW, availH, effectiveGap({ partGap: opts.partGap, toolDiameter: o.toolDiameter }), 2 * screwClearance(o), opts.rotations?.length ? opts.rotations : undefined)));
    return ps.flatMap((p) => packingArrangement(part, p, quantity) ?? []);
  };

  const tryFit = (q: Map<Part, number>): Fit | null => {
    const list: ArrangeItem[] = [...q].filter(([, n]) => n > 0).map(([part, quantity]) => ({ part, quantity }));
    const all = arrange(list, constraints, opts.arranger ?? DEFAULT_ARRANGER).flatMap((a) => [a, turned(a)]);
    const fits = all.filter((a) => a.bbox.maxX <= availW + EPS && a.bbox.maxY <= availH + EPS).sort((a, b) => a.bbox.maxX * a.bbox.maxY - b.bbox.maxX * b.bbox.maxY);
    // With grid: the smallest boxes, every block packing, and the screw-lane packings.
    const tried = grid ? [...fits.slice(0, nCand), ...fits.slice(nCand).filter((a) => a.arranger === 'blocks'), ...laneCandidates(list)] : fits;
    for (const a of tried) {
      if (!grid) return { arrangement: a, placement: null };
      const p = placeOnGrid(a, checkerFor(a.instances, o), stock, fixed, o, coarse, fullWin, true);
      if (p) return { arrangement: a, placement: p };
    }
    return null;
  };

  const ordered = items.map((it, k) => ({ it, k })).sort((a, b) => (b.it.priority ?? 0) - (a.it.priority ?? 0) || a.k - b.k).map((x) => x.it);
  const q = new Map<Part, number>();
  let best: Fit | null = null;
  let total = 0;
  let used = 0;
  for (const it of ordered) {
    const area = partArea(it.part);
    const cap = Math.max(0, Math.min(it.quantity ?? Infinity, Math.floor((availW * availH - used) / area + EPS)));
    const base = q.get(it.part) ?? 0;
    const limit = Math.min(base + cap, base + maxCount - total);
    const seen = new Map<number, Fit | null>();
    const ok = (n: number): boolean => {
      if (!seen.has(n)) seen.set(n, tryFit(new Map(q).set(it.part, n)));
      return !!seen.get(n);
    };
    // Gallop then bisect (monotonic assumption), then try one more count to be safe.
    let lo = base;
    let hi = limit + 1;
    for (let step = 1; lo + step <= limit; step *= 2) {
      if (!ok(lo + step)) {
        hi = lo + step;
        break;
      }
      lo += step;
    }
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (ok(mid)) lo = mid;
      else hi = mid;
    }
    while (lo + 2 <= limit && ok(lo + 2)) lo += 2;
    if (lo > base) {
      best = seen.get(lo)!;
      total += lo - base;
      used += (lo - base) * area;
      q.set(it.part, lo);
    }
  }
  if (!best) return null;

  const a = best.arrangement;
  let rect: Rect;
  let t: Vec2;
  if (!grid) {
    rect = { x: stock.x ?? 0, y: stock.y ?? 0, w: stock.w, h: stock.h };
    t = { x: rect.x + margin, y: rect.y + margin };
  } else {
    const c = best.placement!;
    const win: Window = { x0: c.t.x - coarse, x1: c.t.x + coarse + EPS, y0: c.t.y - coarse, y1: c.t.y + coarse + EPS };
    const fine = placeOnGrid(a, checkerFor(a.instances, o), stock, fixed, o, o.step, win, false) ?? c;
    const p = snapToGrid(fine.score > c.score || (fine.score === c.score && fine.total >= c.total) ? fine : c, fixed, o);
    rect = p.stock;
    t = p.t;
  }
  const instances = translateInstances(a.instances, t);
  const counts: Record<string, number> = {};
  for (const i of instances) counts[i.part.id] = (counts[i.part.id] ?? 0) + 1;
  const r = grid ? stockInRect(instances, rect, o) : null;
  const upperBound = Math.max(instances.length, fillUpperBound(items, stock, opts));
  return { instances, count: instances.length, counts, arranger: a.arranger, stock: rect, screws: r?.screws ?? [], violations: r?.violations ?? [], upperBound };
}
