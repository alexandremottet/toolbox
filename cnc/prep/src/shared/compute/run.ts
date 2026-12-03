import {
  type FillResult,
  type FillVariant,
  type FixingKind,
  type Instance,
  type Rect,
  type StockAnchor,
  autoLayout,
  fillStock,
  fillVariants,
  layoutVariants,
  bboxEmpty,
  layoutBBox,
  minimumStock,
  stockNoGrid,
} from '@toolbox/cnc-stock';
import type { PrepPart, StockParams } from '../data';
import { snapToAnchor, stockOptions, toStockPart } from '../prep/derive';
import { parkSpots } from '../prep/park';

/** `anchor`: reused jig, the stock reference corner only goes where it fits (grid mode). */
export type ComputeRequest =
  | { kind: 'auto'; mode: 'grid' | 'free'; parts: PrepPart[]; params: StockParams; anchor?: StockAnchor | null }
  | { kind: 'minimum'; instances: Instance[]; params: StockParams; anchor?: StockAnchor | null }
  | { kind: 'snap'; instances: Instance[]; params: StockParams }
  | { kind: 'fill'; mode: 'grid' | 'free'; parts: PrepPart[]; params: StockParams; anchor?: StockAnchor | null };

export interface PlacedInstance {
  partId: string;
  x: number;
  y: number;
  rotation: number;
  /** Left outside the stock (fill target). */
  parked?: boolean;
}

/** One fixing proposition, ready to apply to the project. */
export interface VariantSummary {
  id: string;
  label: string;
  fixing: FixingKind;
  minTotal: number;
  count: number;
  upperBound: number;
  notes: string[];
  screws: number;
  placed: PlacedInstance[];
  stockRect: Rect;
  /** Fill target: total wanted, copies parked outside the stock, per-part message. */
  target?: number;
  parked?: number;
  message?: string;
}

/** Parts placed by the last fill, area bound, and the target / parked copies when quantities are targets. */
export interface FillCount {
  count: number;
  bound: number | null;
  target?: number;
  parked?: number;
}

export interface ComputeResult {
  /** null = nothing usable found. */
  placed: PlacedInstance[] | null;
  stockRect: Rect | null;
  message?: string;
  /** Fill mode: parts placed on the given stock. */
  count?: number;
  /** Fill mode: area bound on the count. */
  upperBound?: number;
  /** Fill target: total wanted and copies parked outside the stock. */
  target?: number;
  parked?: number;
  /** Grid mode: fixing propositions, best first; `placed` is the default one. */
  variants?: VariantSummary[];
}

const placed = (list: Instance[]): PlacedInstance[] => list.map((i) => ({ partId: i.part.id, x: i.x, y: i.y, rotation: i.rotation }));

interface Target {
  parts: PrepPart[];
  gap: number;
}

/** Copies short of the target, parked right of the stock, with a per-part message. */
function parkRest(t: Target, counts: Record<string, number>, stock: Rect): { parked: PlacedInstance[]; target: number; message: string } {
  const wanted = t.parts.filter((x) => x.quantity > 0);
  const rest = wanted.map((part) => ({ part, count: Math.max(0, part.quantity - (counts[part.id] ?? 0)) }));
  const parked = parkSpots(rest, stock, t.gap).map((s) => ({ ...s, parked: true }));
  const total = wanted.reduce((n, x) => n + x.quantity, 0);
  const lines = rest.filter((r) => r.count > 0).map((r) => `${r.part.name} : ${counts[r.part.id] ?? 0} placées, ${r.count} hors brut`);
  const placedN = total - parked.length;
  return { parked, target: total, message: parked.length ? lines.join(' · ') : `Toutes les pièces placées (${placedN})` };
}

function withParked(t: Target, r: FillResult): Pick<VariantSummary, 'placed' | 'target' | 'parked' | 'message'> {
  const k = parkRest(t, r.counts, r.stock);
  return { placed: [...placed(r.instances), ...k.parked], target: k.target, parked: k.parked.length, message: k.message };
}

const summary = (v: FillVariant, t?: Target): VariantSummary => ({
  id: v.id,
  label: v.label,
  fixing: v.fixing,
  minTotal: v.minTotal,
  count: v.count,
  upperBound: v.upperBound,
  notes: v.notes,
  screws: v.screws.length,
  placed: placed(v.result.instances),
  stockRect: v.result.stock,
  ...(t ? withParked(t, v.result) : {}),
});

/** Default proposition: full rules when it exists, else the first one. */
export const defaultVariant = <T extends { fixing: FixingKind }>(vs: T[]): T | undefined => vs.find((v) => v.fixing === 'full') ?? vs[0];

function withVariants(vs: FillVariant[], empty: string, t?: Target): ComputeResult {
  const list = vs.map((v) => summary(v, t));
  const d = defaultVariant(list);
  if (!d) return { placed: null, stockRect: null, count: 0, message: empty, variants: [] };
  return { placed: d.placed, stockRect: d.stockRect, count: d.count, upperBound: d.upperBound, variants: list, ...(t ? { target: d.target, parked: d.parked, message: d.message } : {}) };
}

function snap(instances: Instance[], p: StockParams): ComputeResult {
  const r = stockNoGrid(instances, { clampMargin: p.clampMargin, toolDiameter: p.toolDiameter, reference: { x: p.refX, y: p.refY }, corner: 'bl' });
  return r ? { placed: placed(r.instances), stockRect: r.stock } : { placed: null, stockRect: null, message: 'Rien à caler.' };
}

/** Given stock, most parts: list order = priority, quantity 0 = left out; with fillTarget quantity is a cap and the rest is parked. */
function fill(parts: PrepPart[], mode: 'grid' | 'free', p: StockParams, anchor: StockAnchor | null): ComputeResult {
  const items = parts.filter((x) => x.quantity > 0).map((x, k, all) => ({ part: toStockPart(x), priority: all.length - k, ...(p.fillTarget ? { quantity: x.quantity } : {}) }));
  const t: Target | undefined = p.fillTarget ? { parts, gap: p.partGap + p.toolDiameter } : undefined;
  if (!items.length) return { placed: null, stockRect: null, message: 'Aucune pièce à placer (quantités à 0).' };
  const grid = mode === 'grid';
  const fixed = p.fillX !== null && p.fillY !== null;
  const given = fixed ? { x: p.fillX!, y: p.fillY! } : null;
  const pos = given ? (grid && anchor ? snapToAnchor({ ...given, w: p.fillW, h: p.fillH }, anchor, p.pitch) : given) : grid ? {} : { x: p.refX, y: p.refY };
  const stock = { w: p.fillW, h: p.fillH, ...pos };
  const empty = `Aucune pièce ne tient dans ${p.fillW} × ${p.fillH} mm avec ces règles.`;
  if (grid) return withVariants(fillVariants(items, stock, { ...stockOptions(p, anchor), partGap: p.partGap, optimizeStockPosition: !fixed, clampMargin: p.clampMargin }), empty, t);
  const r = fillStock(items, stock, { partGap: p.partGap, toolDiameter: p.toolDiameter, grid: false, clampMargin: p.clampMargin });
  if (!r) return { placed: null, stockRect: null, count: 0, message: empty };
  if (!t) return { placed: placed(r.instances), stockRect: r.stock, count: r.count, upperBound: r.upperBound };
  const k = withParked(t, r);
  return { ...k, stockRect: r.stock, count: r.count, upperBound: r.upperBound };
}

/** Heavy part (0.3 to 0.5 s): runs in a worker, or inline when there is none. */
export function runCompute(req: ComputeRequest): ComputeResult {
  const p = req.params;
  if (req.kind === 'snap') return snap(req.instances, p);
  if (req.kind === 'fill') return fill(req.parts, req.mode, p, req.anchor ?? null);
  const anchor = req.anchor ?? null;
  if (req.kind === 'minimum') {
    if (bboxEmpty(layoutBBox(req.instances))) return { placed: null, stockRect: null, message: 'Aucune pièce placée.' };
    const r = minimumStock(req.instances, stockOptions(p, anchor));
    return r
      ? { placed: placed(r.instances), stockRect: r.stock }
      : { placed: null, stockRect: null, message: `Aucun brut ne respecte les règles de vis dans ${p.maxW} × ${p.maxH} mm.` };
  }
  const items = req.parts.filter((x) => x.quantity > 0).map((x) => ({ part: toStockPart(x), quantity: x.quantity }));
  if (!items.length) return { placed: null, stockRect: null, message: 'Aucune pièce à agencer (quantités à 0).' };
  if (req.mode === 'free') {
    const r = autoLayout(items, { partGap: p.partGap, toolDiameter: p.toolDiameter, evaluate: 'bbox' });
    return r ? snap(r.arrangement.instances, p) : { placed: null, stockRect: null, message: 'Agencement impossible.' };
  }
  const vs = layoutVariants(items, { ...stockOptions(p, anchor), partGap: p.partGap, clampMargin: p.clampMargin });
  if (vs.length) return withVariants(vs, 'Agencement impossible.');
  const r = autoLayout(items, { ...stockOptions(p, anchor), partGap: p.partGap });
  if (!r) return { placed: null, stockRect: null, message: 'Agencement impossible.' };
  if (!r.stock) {
    return {
      placed: placed(r.arrangement.instances),
      stockRect: null,
      message: `Aucun brut ne respecte les règles de vis dans ${p.maxW} × ${p.maxH} mm : agencement gardé sans brut.`,
    };
  }
  return { placed: placed(r.stock.instances), stockRect: r.stock.stock };
}
