// Fixing variants ("propositions"): full screw rules, few screws + clamps, or no screw (gauge + clamps only).
import type { Rect } from '../geometry';
import type { ArrangeItem } from '../layout';
import { type FillItem, type FillOptions, type FillResult, type FillStock, fillStock } from './fill';
import { type AutoLayoutOptions, type Screw, STOCK_DEFAULTS, anchorBottom, anchorLeft, autoLayout, stockNoGrid } from './index';

/** full = minTotal + quadrant rules; few = a few screws, no quadrant rule; none = no screw in the stock. */
export type FixingKind = 'full' | 'few' | 'none';

export interface FillVariant {
  id: string;
  fixing: FixingKind;
  /** Screw rules the variant was searched with (0 / 0 for 'none'). */
  minTotal: number;
  minPerQuadrant: number;
  label: string;
  count: number;
  upperBound: number;
  /** Grid frame; 'none' keeps the parts inside the stock minus clampMargin. */
  result: FillResult;
  screws: Screw[];
  notes: string[];
}

export interface VariantOptions {
  /** Clamps (sauterelles) holding the stock, shown in the notes. */
  clamps?: number;
  /** Screw minimums tried for the 'few' variants, most first. */
  fewScrews?: number[];
}

const FULL_LABEL = 'Grille, vis complètes';
const FEW_LABEL = 'Grille, peu de vis';
const NONE_LABEL = 'Sans vis, patron + sauterelles';

const plural = (n: number, w: string): string => `${n} ${w}${n > 1 ? 's' : ''}`;

function variant(id: string, fixing: FixingKind, minTotal: number, minPerQuadrant: number, r: FillResult, clamps: number, clampMargin: number): FillVariant {
  const notes =
    fixing === 'full'
      ? [`${plural(r.screws.length, 'vis')}, ≥ ${minPerQuadrant} par quart`]
      : fixing === 'few'
        ? [`${plural(r.screws.length, 'vis')} + ${plural(clamps, 'sauterelle')}`, `≥ ${minTotal} vis, pas de règle par quart`]
        : [`0 vis + ${plural(clamps, 'sauterelle')}`, `Patron vissé sur la grille, zone de bridage ${clampMargin} mm`];
  const label = fixing === 'full' ? FULL_LABEL : fixing === 'few' ? `${FEW_LABEL} (≥ ${minTotal})` : NONE_LABEL;
  return { id, fixing, minTotal, minPerQuadrant, label, count: r.count, upperBound: r.upperBound, result: r, screws: r.screws, notes };
}

const order: Record<FixingKind, number> = { full: 0, few: 1, none: 2 };
const byCount = (a: FillVariant, b: FillVariant): number => b.count - a.count || order[a.fixing] - order[b.fixing] || b.minTotal - a.minTotal;

/** 'few' variants kept only when they place more parts than every kept variant with more screws. */
function fewVariants(make: (m: number) => FillVariant | null, start: FillVariant | null, ms: number[]): FillVariant[] {
  const out: FillVariant[] = [];
  let best = start;
  for (const m of ms) {
    if (best && best.count >= best.upperBound) break;
    const v = make(m);
    if (!v || (best && v.count <= best.count)) continue;
    out.push(v);
    best = v;
  }
  return out;
}

/** Given stock: variants A (full rules), B (few screws, only when they gain parts) and C (no screw), most parts first. */
export function fillVariants(items: FillItem[], stock: FillStock, opts: FillOptions & VariantOptions = {}): FillVariant[] {
  const clamps = opts.clamps ?? 2;
  const clampMargin = opts.clampMargin ?? 20;
  const minTotal = opts.minTotal ?? STOCK_DEFAULTS.minTotal;
  const minQ = opts.minPerQuadrant ?? STOCK_DEFAULTS.minPerQuadrant;
  const ms = (opts.fewScrews ?? [3, 2, 1]).filter((m) => m >= 1 && (m < minTotal || minQ > 0));
  const grid = { ...opts, grid: true };
  const ra = fillStock(items, stock, grid);
  const a = ra ? variant('A', 'full', minTotal, minQ, ra, clamps, clampMargin) : null;
  const few = fewVariants(
    (m) => {
      const r = fillStock(items, stock, { ...grid, minTotal: m, minPerQuadrant: 0 });
      return r ? variant(`B${m}`, 'few', m, 0, r, clamps, clampMargin) : null;
    },
    a,
    ms,
  );
  const placed = a?.result.stock ?? few[0]?.result.stock;
  const pos = stock.x !== undefined && stock.y !== undefined ? { x: stock.x, y: stock.y } : placed ? { x: placed.x, y: placed.y } : { x: 0, y: 0 };
  const rc = fillStock(items, { w: stock.w, h: stock.h, ...pos }, { ...opts, grid: false, clampMargin });
  const c = rc ? variant('C', 'none', 0, 0, rc, clamps, clampMargin) : null;
  return [...(a ? [a] : []), ...few, ...(c ? [c] : [])].sort(byCount);
}

const area = (r: Rect): number => r.w * r.h;

function asFill(instances: FillResult['instances'], stock: Rect, screws: Screw[], arranger: string): FillResult {
  const counts: Record<string, number> = {};
  for (const i of instances) counts[i.part.id] = (counts[i.part.id] ?? 0) + 1;
  return { instances, count: instances.length, counts, arranger, stock, screws, violations: [], upperBound: instances.length };
}

/** Quantity mode: same parts, smallest stock per fixing (A, B when smaller, C = bbox + clampMargin), smallest stock first. */
export function layoutVariants(items: ArrangeItem[], opts: AutoLayoutOptions & VariantOptions & { clampMargin?: number } = {}): FillVariant[] {
  const clamps = opts.clamps ?? 2;
  const clampMargin = opts.clampMargin ?? 20;
  const minTotal = opts.minTotal ?? STOCK_DEFAULTS.minTotal;
  const minQ = opts.minPerQuadrant ?? STOCK_DEFAULTS.minPerQuadrant;
  const ms = (opts.fewScrews ?? [3, 2, 1]).filter((m) => m >= 1 && (m < minTotal || minQ > 0));
  const run = (id: string, fixing: FixingKind, mt: number, mq: number): FillVariant | null => {
    const r = autoLayout(items, { ...opts, minTotal: mt, minPerQuadrant: mq });
    if (!r?.stock) return null;
    return variant(id, fixing, mt, mq, asFill(r.stock.instances, r.stock.stock, r.stock.screws, r.arrangement.arranger), clamps, clampMargin);
  };
  const a = run('A', 'full', minTotal, minQ);
  // count is the same everywhere: 'few' must give a smaller stock.
  const few: FillVariant[] = [];
  let best = a;
  for (const m of ms) {
    const v = run(`B${m}`, 'few', m, 0);
    if (!v || (best && area(v.result.stock) >= area(best.result.stock) - 1e-6)) continue;
    few.push(v);
    best = v;
  }
  const bb = autoLayout(items, { ...opts, evaluate: 'bbox' });
  let c: FillVariant | null = null;
  if (bb) {
    const placed = a?.result.stock ?? few[0]?.result.stock;
    const an = opts.anchor;
    // Same reference corner as the grid variants, so an existing jig still fits.
    const ref = placed ? (an ? { x: anchorLeft(an) ? placed.x : placed.x + placed.w, y: anchorBottom(an) ? placed.y : placed.y + placed.h } : { x: placed.x, y: placed.y }) : { x: 0, y: 0 };
    const ng = stockNoGrid(bb.arrangement.instances, { clampMargin, toolDiameter: opts.toolDiameter, reference: ref, ...(an ? { corner: an.corner } : {}) });
    if (ng) c = variant('C', 'none', 0, 0, asFill(ng.instances, ng.stock, [], bb.arrangement.arranger), clamps, clampMargin);
  }
  return [...(a ? [a] : []), ...few, ...(c ? [c] : [])].sort((x, y) => area(x.result.stock) - area(y.result.stock) || order[x.fixing] - order[y.fixing]);
}
