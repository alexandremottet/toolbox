// Minimum stock on the bed grid: layout offset search + screw set, forced stock, screw validation, no-grid mode.
import { type Contour, type Rect, type Vec2, bboxEmpty, distToSegment, expandRect, pointInContour, rectContains, rectOfBBox } from '../geometry';
import { type ArrangeConstraints, type ArrangeItem, type Arrangement, type Instance, DEFAULT_ARRANGER, arrange, effectiveGap, instanceBBox, layoutBBox, layoutContours, placedContours, translateInstances } from '../layout';
import { ScrewChecker } from './screws';

export { ScrewChecker, outerContours } from './screws';

export interface GridOptions {
  pitchX?: number;
  pitchY?: number;
}

export interface StockOptions extends GridOptions {
  /** Screw head diameter, mm. */
  headDiameter?: number;
  /** From the screw head edge to the real contour, mm. */
  screwMargin?: number;
  /** Part bbox or screw head to the stock edge, mm. */
  edgeMargin?: number;
  minTotal?: number;
  /** Per quadrant around the stock centre; a screw on a centre line counts for both sides. */
  minPerQuadrant?: number;
  /** Offset search step, mm. */
  step?: number;
  /** Screws allowed inside a part's inner holes (still clear of the contour). */
  screwsInPartHoles?: boolean;
  /** Grid rows / columns looked at beyond the parts on each side. */
  searchRings?: number;
  /** A screw on a centre line counts for no quadrant instead of both sides. */
  strictQuadrants?: boolean;
  /** Largest stock the bed takes (X, Y), mm. */
  maxStock?: { w: number; h: number };
  /** Forced Ø of the area a screw takes (centre → contour = Ø/2); unset or ≤ 0 = head Ø + 2 × screwMargin. */
  screwFootprint?: number;
  /** Cutter Ø: every part takes its contour + a band of this width; part clearances count from it, 0 = none. */
  toolDiameter?: number;
  /** Existing jig: the stock reference corner must sit on these coordinates modulo the pitch. */
  anchor?: StockAnchor | null;
}

/** Stock corner a printed jig locates, and its coordinates modulo the pitch (grid frame). */
export interface StockAnchor {
  corner: 'bl' | 'br' | 'tl' | 'tr';
  x: number;
  y: number;
}

export const anchorLeft = (a: StockAnchor): boolean => a.corner === 'bl' || a.corner === 'tl';
export const anchorBottom = (a: StockAnchor): boolean => a.corner === 'bl' || a.corner === 'br';
/** Nearest value ≤ v (dir -1) or ≥ v (dir 1) that is ≡ r modulo p. */
export const onLattice = (v: number, r: number, p: number, dir: -1 | 1): number => r + (dir < 0 ? Math.floor((v - r) / p + EPS) : Math.ceil((v - r) / p - EPS)) * p;

export type ResolvedStockOptions = Required<StockOptions>;

export const STOCK_DEFAULTS: ResolvedStockOptions = {
  pitchX: 50,
  pitchY: 50,
  headDiameter: 10,
  screwMargin: 6,
  edgeMargin: 5,
  minTotal: 4,
  minPerQuadrant: 1,
  step: 0.5,
  screwsInPartHoles: true,
  searchRings: 2,
  strictQuadrants: false,
  maxStock: { w: Infinity, h: Infinity },
  screwFootprint: 0,
  toolDiameter: 0,
  anchor: null,
};

export const resolveStockOptions = (o: StockOptions = {}): ResolvedStockOptions => ({ ...STOCK_DEFAULTS, ...stripUndefined(o) });

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** Grid hole used by a screw: (x, y) = (i · pitchX, j · pitchY) from the reference hole. */
export interface Screw {
  i: number;
  j: number;
  x: number;
  y: number;
}

/** Counts per quadrant of the stock: bottom-left, bottom-right, top-left, top-right. */
export interface Quadrants {
  bl: number;
  br: number;
  tl: number;
  tr: number;
}

export type ViolationKind = 'offGrid' | 'outsideStock' | 'insidePart' | 'tooClose' | 'partOutsideStock' | 'minTotal' | 'minPerQuadrant' | 'partGap';

export interface Violation {
  kind: ViolationKind;
  message: string;
  screw?: Vec2;
  quadrant?: keyof Quadrants;
  /** Indices of the instances involved. */
  instances?: number[];
}

export interface StockResult {
  /** Grid frame: reference hole at (0, 0). */
  stock: Rect;
  screws: Screw[];
  /** Parts bbox min corner modulo the pitch, i.e. the layout position relative to the grid. */
  offset: Vec2;
  /** Added to the input layout coordinates to reach the grid frame. */
  translate: Vec2;
  /** Instances in the grid frame. */
  instances: Instance[];
  quadrants: Quadrants;
  violations: Violation[];
}

const EPS = 1e-6;
const mod = (a: number, p: number): number => ((a % p) + p) % p;

export function quadrantCounts(stock: Rect, screws: Vec2[], strict = false): Quadrants {
  const cx = stock.x + stock.w / 2;
  const cy = stock.y + stock.h / 2;
  const t = strict ? -EPS : EPS;
  const q: Quadrants = { bl: 0, br: 0, tl: 0, tr: 0 };
  for (const s of screws) {
    const left = s.x <= cx + t;
    const right = s.x >= cx - t;
    const bottom = s.y <= cy + t;
    const top = s.y >= cy - t;
    if (left && bottom) q.bl++;
    if (right && bottom) q.br++;
    if (left && top) q.tl++;
    if (right && top) q.tr++;
  }
  return q;
}

function ruleViolations(stock: Rect, screws: Vec2[], o: ResolvedStockOptions): Violation[] {
  const out: Violation[] = [];
  if (screws.length < o.minTotal) out.push({ kind: 'minTotal', message: `${screws.length} vis, minimum ${o.minTotal}.` });
  const q = quadrantCounts(stock, screws, o.strictQuadrants);
  const names: Record<keyof Quadrants, string> = { bl: 'avant gauche', br: 'avant droit', tl: 'arrière gauche', tr: 'arrière droit' };
  for (const k of ['bl', 'br', 'tl', 'tr'] as const)
    if (q[k] < o.minPerQuadrant) out.push({ kind: 'minPerQuadrant', quadrant: k, message: `Quart ${names[k]} : ${q[k]} vis, minimum ${o.minPerQuadrant}.` });
  return out;
}

/** Cutter band width around every part (holes included), mm. */
export const toolBand = (o: { toolDiameter?: number }): number => Math.max(0, o.toolDiameter ?? 0);

/** Centre → raw contour distance a screw needs: (footprint radius, or head radius + margin) + tool band. */
export const screwClearance = (o: ResolvedStockOptions): number => (o.screwFootprint > 0 ? o.screwFootprint / 2 : o.headDiameter / 2 + o.screwMargin) + toolBand(o);

/** Raw part bbox → stock edge: edge margin + tool band. */
export const partEdge = (o: ResolvedStockOptions): number => o.edgeMargin + toolBand(o);

/** Centre → stock edge: head + edge margin, and the whole forced footprint inside the stock. */
export const screwReach = (o: ResolvedStockOptions): number => Math.max(o.headDiameter / 2 + o.edgeMargin, o.screwFootprint > 0 ? o.screwFootprint / 2 : 0);

export const checkerFor = (instances: Instance[], o: ResolvedStockOptions): ScrewChecker =>
  new ScrewChecker(layoutContours(instances), screwClearance(o), o.screwsInPartHoles);

/** Grid holes in [x0, x1] × [y0, y1] that clear the parts once the layout is moved by t. */
export function validHoles(checker: ScrewChecker, t: Vec2, x0: number, x1: number, y0: number, y1: number, o: ResolvedStockOptions): Screw[] {
  const out: Screw[] = [];
  const i1 = Math.floor(x1 / o.pitchX + EPS);
  const j1 = Math.floor(y1 / o.pitchY + EPS);
  for (let i = Math.ceil(x0 / o.pitchX - EPS); i <= i1; i++)
    for (let j = Math.ceil(y0 / o.pitchY - EPS); j <= j1; j++) {
      const x = i * o.pitchX;
      const y = j * o.pitchY;
      if (checker.ok({ x: x - t.x, y: y - t.y })) out.push({ i, j, x, y });
    }
  return out;
}

/** Screws whose reach fits in the rect. */
export const screwsInside = (screws: Screw[], rect: Rect, reach: number): Screw[] =>
  screws.filter((s) => s.x - reach >= rect.x - EPS && s.x + reach <= rect.x + rect.w + EPS && s.y - reach >= rect.y - EPS && s.y + reach <= rect.y + rect.h + EPS);

/** Smallest quadrant count, or -1 when minTotal / minPerQuadrant fail. */
export function rulesScore(rect: Rect, screws: Screw[], o: ResolvedStockOptions): number {
  if (screws.length < o.minTotal) return -1;
  const q = quadrantCounts(rect, screws, o.strictQuadrants);
  const minQ = Math.min(q.bl, q.br, q.tl, q.tr);
  return minQ < o.minPerQuadrant ? -1 : minQ;
}

interface Candidate {
  area: number;
  minQ: number;
  total: number;
  rect: Rect;
  screws: Screw[];
  offset: Vec2;
}

const better = (a: Candidate, b: Candidate | null): boolean => {
  if (!b) return true;
  if (a.area < b.area - EPS) return true;
  if (a.area > b.area + EPS) return false;
  if (a.minQ !== b.minQ) return a.minQ > b.minQ;
  return a.total > b.total;
};

/** Smallest stock over every layout offset vs the grid (edges = parts + margin or nearest screw lines); null if rules fail. */
export function minimumStock(instances: Instance[], options: StockOptions = {}): StockResult | null {
  const o = resolveStockOptions(options);
  const b = layoutBBox(instances);
  if (bboxEmpty(b) || !(o.pitchX > 0 && o.pitchY > 0 && o.step > 0)) return null;
  const W = b.maxX - b.minX;
  const H = b.maxY - b.minY;
  const reach = screwReach(o);
  const checker = checkerFor(instances, o);
  const e = partEdge(o);
  const nx = Math.max(1, Math.ceil(o.pitchX / o.step - EPS));
  const ny = Math.max(1, Math.ceil(o.pitchY / o.step - EPS));
  let best: Candidate | null = null;

  for (let kx = 0; kx < nx; kx++) {
    const ox = kx * o.step;
    for (let ky = 0; ky < ny; ky++) {
      const oy = ky * o.step;
      const t = { x: ox - b.minX, y: oy - b.minY };
      const r0 = { x0: ox - e, y0: oy - e, x1: ox + W + e, y1: oy + H + e };
      const rx = o.searchRings * o.pitchX;
      const ry = o.searchRings * o.pitchY;
      const valid = validHoles(checker, t, r0.x0 + reach - rx, r0.x1 - reach + rx, r0.y0 + reach - ry, r0.y1 - reach + ry, o);
      // Candidate edges: the parts box, or pushed out to fit the nearest grid lines.
      const lefts = [r0.x0];
      const rights = [r0.x1];
      const bottoms = [r0.y0];
      const tops = [r0.y1];
      for (let k = 0; k < o.searchRings; k++) {
        lefts.push(Math.ceil((r0.x0 + reach) / o.pitchX - EPS - 1 - k) * o.pitchX - reach);
        rights.push(Math.floor((r0.x1 - reach) / o.pitchX + EPS + 1 + k) * o.pitchX + reach);
        bottoms.push(Math.ceil((r0.y0 + reach) / o.pitchY - EPS - 1 - k) * o.pitchY - reach);
        tops.push(Math.floor((r0.y1 - reach) / o.pitchY + EPS + 1 + k) * o.pitchY + reach);
      }
      const an = o.anchor;
      if (an) {
        // The jig fixes the reference corner modulo the pitch: its two edges only take those positions.
        const ring = (v: number, r: number, p: number, dir: -1 | 1): number[] => Array.from({ length: o.searchRings + 1 }, (_, k) => onLattice(v, r, p, dir) + dir * k * p);
        if (anchorLeft(an)) lefts.splice(0, lefts.length, ...ring(r0.x0, an.x, o.pitchX, -1));
        else rights.splice(0, rights.length, ...ring(r0.x1, an.x, o.pitchX, 1));
        if (anchorBottom(an)) bottoms.splice(0, bottoms.length, ...ring(r0.y0, an.y, o.pitchY, -1));
        else tops.splice(0, tops.length, ...ring(r0.y1, an.y, o.pitchY, 1));
      }
      const rects: Rect[] = [];
      for (const l of lefts) for (const r of rights) for (const bo of bottoms) for (const to of tops) rects.push({ x: l, y: bo, w: r - l, h: to - bo });
      rects.sort((a, c) => a.w * a.h - c.w * c.h);
      for (const rect of rects) {
        const area = rect.w * rect.h;
        if (best && area > best.area + EPS) break;
        if (rect.w > o.maxStock.w + EPS || rect.h > o.maxStock.h + EPS) continue;
        const inside = screwsInside(valid, rect, reach);
        const minQ = rulesScore(rect, inside, o);
        if (minQ < 0) continue;
        const cand: Candidate = { area, minQ, total: inside.length, rect, screws: inside, offset: { x: ox, y: oy } };
        if (better(cand, best)) best = cand;
      }
    }
  }
  if (!best) return null;
  const translate = { x: best.offset.x - b.minX, y: best.offset.y - b.minY };
  return {
    stock: best.rect,
    screws: best.screws,
    offset: best.offset,
    translate,
    instances: translateInstances(instances, translate),
    quadrants: quadrantCounts(best.rect, best.screws, o.strictQuadrants),
    violations: [],
  };
}

/** Grid holes whose head + edge margin fit in the stock, and that clear the parts. */
export function screwsInStock(instances: Instance[], stock: Rect, options: StockOptions = {}): Screw[] {
  const o = resolveStockOptions(options);
  const reach = screwReach(o);
  return validHoles(checkerFor(instances, o), { x: 0, y: 0 }, stock.x + reach, stock.x + stock.w - reach, stock.y + reach, stock.y + stock.h - reach, o);
}

function partsViolations(instances: Instance[], stock: Rect, o: ResolvedStockOptions): Violation[] {
  const b = layoutBBox(instances);
  const e = partEdge(o);
  if (bboxEmpty(b) || rectContains(stock, expandRect(rectOfBBox(b), e), EPS)) return [];
  return [{ kind: 'partOutsideStock', message: `Les pièces (+ ${+e.toFixed(3)} mm) dépassent du brut.` }];
}

/** User-forced stock (grid frame, instances already in the grid frame): every valid screw inside it, rules checked. */
export function stockInRect(instances: Instance[], stock: Rect, options: StockOptions = {}): StockResult {
  const o = resolveStockOptions(options);
  const screws = screwsInStock(instances, stock, o);
  const b = layoutBBox(instances);
  return {
    stock,
    screws,
    offset: bboxEmpty(b) ? { x: 0, y: 0 } : { x: mod(b.minX, o.pitchX), y: mod(b.minY, o.pitchY) },
    translate: { x: 0, y: 0 },
    instances,
    quadrants: quadrantCounts(stock, screws, o.strictQuadrants),
    violations: [...partsViolations(instances, stock, o), ...ruleViolations(stock, screws, o)],
  };
}

/** Checks a user-chosen screw set (grid frame); rules are counted on the valid screws only. */
export function validateScrews(instances: Instance[], stock: Rect, screws: Vec2[], options: StockOptions = {}): Violation[] {
  const o = resolveStockOptions(options);
  const reach = screwReach(o);
  const checker = checkerFor(instances, o);
  const out: Violation[] = partsViolations(instances, stock, o);
  const good: Vec2[] = [];
  const at = (s: Vec2): string => `(${+s.x.toFixed(3)}, ${+s.y.toFixed(3)})`;
  for (const s of screws) {
    const fi = s.x / o.pitchX;
    const fj = s.y / o.pitchY;
    let bad: Violation | null = null;
    if (Math.abs(fi - Math.round(fi)) > EPS || Math.abs(fj - Math.round(fj)) > EPS) bad = { kind: 'offGrid', screw: s, message: `Vis ${at(s)} hors grille.` };
    else if (!rectContains(stock, { x: s.x - reach, y: s.y - reach, w: 2 * reach, h: 2 * reach }, EPS))
      bad = { kind: 'outsideStock', screw: s, message: `Vis ${at(s)} trop près du bord du brut ou dehors.` };
    else {
      const p = checker.problem(s);
      if (p === 'insidePart') bad = { kind: p, screw: s, message: `Vis ${at(s)} dans une pièce.` };
      else if (p === 'tooClose') bad = { kind: p, screw: s, message: `Vis ${at(s)} trop près d’un contour.` };
    }
    if (bad) out.push(bad);
    else good.push(s);
  }
  return [...out, ...ruleViolations(stock, good, o)];
}

const cross = (a: Vec2, b: Vec2, c: Vec2): number => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const segsCross = (a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;

/** Distance between two contour sets, 0 when they overlap or one is inside the other. */
function contoursDistance(a: Contour[], b: Contour[]): number {
  let d = Infinity;
  for (const ca of a)
    for (const cb of b) {
      if ((ca.length && pointInContour(ca[0]!, cb)) || (cb.length && pointInContour(cb[0]!, ca))) return 0;
      for (let i = 0; i < ca.length; i++) {
        const p = ca[i]!;
        const q = ca[(i + 1) % ca.length]!;
        for (let j = 0; j < cb.length; j++) {
          const r = cb[j]!;
          const s = cb[(j + 1) % cb.length]!;
          if (segsCross(p, q, r, s)) return 0;
          d = Math.min(d, distToSegment(p, r, s), distToSegment(r, p, q));
        }
      }
    }
  return d;
}

/** Pairs of instances whose borders (contour + toolDiameter band) are closer than `partGap` (overlap included). */
export function gapViolations(instances: Instance[], partGap: number, toolDiameter = 0): Violation[] {
  const gap = effectiveGap({ partGap, toolDiameter });
  const boxes = instances.map(instanceBBox);
  const shapes = instances.map(placedContours);
  const out: Violation[] = [];
  for (let i = 0; i < instances.length; i++)
    for (let j = i + 1; j < instances.length; j++) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      if (a.minX - b.maxX >= gap || b.minX - a.maxX >= gap || a.minY - b.maxY >= gap || b.minY - a.maxY >= gap) continue;
      const d = contoursDistance(shapes[i]!, shapes[j]!);
      if (d >= gap - EPS) continue;
      const msg = d <= EPS ? `Pièces ${i + 1} et ${j + 1} se touchent ou se chevauchent.` : `Pièces ${i + 1} et ${j + 1} à ${+d.toFixed(1)} mm (écart ${+gap.toFixed(3)} mm).`;
      out.push({ kind: 'partGap', instances: [i, j], message: msg });
    }
  return out;
}

export type Corner = 'bl' | 'br' | 'tl' | 'tr';

export interface NoGridOptions {
  /** Margin added on each side of the parts bbox (room for clamps), mm. */
  clampMargin?: number;
  /** Where the chosen stock corner goes, in the user's frame. */
  reference?: Vec2;
  corner?: Corner;
  /** Cutter Ø: added to the clamp margin. */
  toolDiameter?: number;
}

export interface NoGridResult {
  stock: Rect;
  translate: Vec2;
  instances: Instance[];
}

/** No grid: stock = parts bbox + clamp margin + tool band, its `corner` put on the user's reference point. */
export function stockNoGrid(instances: Instance[], opts: NoGridOptions = {}): NoGridResult | null {
  const m = (opts.clampMargin ?? 20) + toolBand(opts);
  const ref = opts.reference ?? { x: 0, y: 0 };
  const corner = opts.corner ?? 'bl';
  const b = layoutBBox(instances);
  if (bboxEmpty(b)) return null;
  const w = b.maxX - b.minX + 2 * m;
  const h = b.maxY - b.minY + 2 * m;
  const sx = corner === 'bl' || corner === 'tl' ? ref.x : ref.x - w;
  const sy = corner === 'bl' || corner === 'br' ? ref.y : ref.y - h;
  const translate = { x: sx + m - b.minX, y: sy + m - b.minY };
  return { stock: { x: sx, y: sy, w, h }, translate, instances: translateInstances(instances, translate) };
}

export interface AutoLayoutOptions extends ArrangeConstraints, StockOptions {
  /** Arranger id, or 'auto' for every registered one. */
  arranger?: string;
  /** 'stock' ranks the best bbox candidates by stock area; 'bbox' keeps the smallest bbox. */
  evaluate?: 'stock' | 'bbox';
  /** How many bbox candidates get the stock search. */
  candidates?: number;
  /** Offset step used to rank candidates; the winner is redone with `step`. */
  coarseStep?: number;
}

export interface AutoLayoutResult {
  arrangement: Arrangement;
  /** Grid frame result; null when no candidate meets the screw rules (or evaluate = 'bbox'). */
  stock: StockResult | null;
}

/** Arranges the items, then keeps the candidate whose minimum stock is smallest. */
export function autoLayout(items: ArrangeItem[], opts: AutoLayoutOptions = {}): AutoLayoutResult | null {
  const all = arrange(items, opts, opts.arranger ?? DEFAULT_ARRANGER);
  if (!all.length) return null;
  if (opts.evaluate === 'bbox') return { arrangement: all[0]!, stock: null };
  const area = (r: StockResult | null): number => (r ? r.stock.w * r.stock.h : Infinity);
  const coarse = { ...opts, step: Math.max(opts.coarseStep ?? 2, opts.step ?? STOCK_DEFAULTS.step) };
  let best: { arrangement: Arrangement; area: number } | null = null;
  for (const c of all.slice(0, Math.max(1, opts.candidates ?? 6))) {
    const a = area(minimumStock(c.instances, coarse));
    if (!best || a < best.area - EPS) best = { arrangement: c, area: a };
  }
  const arrangement = best!.arrangement;
  return { arrangement, stock: minimumStock(arrangement.instances, opts) };
}

export * from './fill';
export * from './variants';
