import {
  type BBox,
  type GaugeResult,
  type Instance,
  type Quadrants,
  type Rect,
  type Screw,
  type StockAnchor,
  type StockOptions,
  type Violation,
  bboxEmpty,
  expandRect,
  freeGauge,
  gapViolations,
  gridGauge,
  holeContours,
  instanceBBox,
  layoutBBox,
  outerContours,
  placedContours,
  quadrantCounts,
  rectContains,
  rectOfBBox,
  screwsInStock,
  validateScrews,
} from '@toolbox/cnc-stock';
import type { Corner, GaugeParams, PrepInstance, PrepPart, PrepProject, StockParams } from '../data';

export const screwKey = (s: { i: number; j: number }): string => `${s.i},${s.j}`;

export function stockOptions(p: StockParams, anchor: StockAnchor | null = null): StockOptions {
  return {
    anchor,
    pitchX: p.pitch,
    pitchY: p.pitch,
    headDiameter: p.headDiameter,
    screwMargin: p.screwMargin,
    edgeMargin: p.edgeMargin,
    minTotal: p.minTotal,
    minPerQuadrant: p.minPerQuadrant,
    maxStock: { w: p.maxW, h: p.maxH },
    toolDiameter: p.toolDiameter,
    ...(p.screwFootprint !== null ? { screwFootprint: p.screwFootprint } : {}),
  };
}

export const toStockPart = (p: PrepPart) => ({ id: p.id, name: p.name, contours: p.contours });

const resolve = (project: Pick<PrepProject, 'parts' | 'instances'>, parked: boolean): { id: string; inst: Instance }[] => {
  const byId = new Map(project.parts.map((p) => [p.id, toStockPart(p)]));
  return project.instances.flatMap((i: PrepInstance) => {
    const part = byId.get(i.partId);
    return part && !!i.parked === parked ? [{ id: i.id, inst: { part, x: i.x, y: i.y, rotation: i.rotation } }] : [];
  });
};

/** Instances in the stock rules (parked ones, left outside on purpose, are out of every check). */
export const resolveInstances = (project: Pick<PrepProject, 'parts' | 'instances'>): Instance[] => resolve(project, false).map((r) => r.inst);

export interface Derived {
  /** Placed (not parked) instances. */
  instances: Instance[];
  /** Instance ids, parallel to `instances`. */
  instanceIds: string[];
  /** Parked instances (outside the stock, no rule applies). */
  parked: { id: string; inst: Instance }[];
  bbox: BBox | null;
  stock: Rect | null;
  /** Grid holes that clear the parts and fit the stock (manual mode: the user's screws). */
  candidates: Screw[];
  /** Candidates not switched off. */
  chosen: Screw[];
  violations: Violation[];
  quadrants: Quadrants | null;
  /** Screw keys ("i,j") and instance indices to draw in red. */
  badScrews: Set<string>;
  badInstances: Set<number>;
}

type Rules = Omit<Derived, 'instanceIds' | 'parked'>;

/** Screw rules of the chosen fixing. */
export function fixingOptions(project: Pick<PrepProject, 'params' | 'fixing'>): StockOptions {
  const o = stockOptions(project.params);
  return project.fixing.kind === 'few' ? { ...o, minTotal: project.fixing.minTotal, minPerQuadrant: 0 } : o;
}

const keyOf = (s: { x: number; y: number }, pitch: number): string => `${Math.round(s.x / pitch)},${Math.round(s.y / pitch)}`;

/** Instances whose bbox + margin leaves the stock. */
function outside(instances: Instance[], stock: Rect, margin: number): number[] {
  return instances.flatMap((i, k) => (rectContains(stock, expandRect(rectOfBBox(instanceBBox(i)), margin), 1e-6) ? [] : [k]));
}

function marks(violations: Violation[], pitch: number, extra: number[] = []): Pick<Derived, 'badScrews' | 'badInstances'> {
  const badScrews = new Set<string>();
  const badInstances = new Set<number>(extra);
  for (const v of violations) {
    if (v.screw) badScrews.add(keyOf(v.screw, pitch));
    for (const i of v.instances ?? []) badInstances.add(i);
  }
  return { badScrews, badInstances };
}

/** Manual mode: nothing searched, every rule only reported. */
function deriveManual(project: PrepProject, instances: Instance[], bbox: BBox | null): Rules {
  const p = project.params;
  const gaps = gapViolations(instances, p.partGap, p.toolDiameter);
  const none = { candidates: [], chosen: [], quadrants: null };
  if (project.stockMode === 'free') {
    const stock = project.stockRect;
    const out = stock ? outside(instances, stock, p.clampMargin + p.toolDiameter) : [];
    const v: Violation[] = [
      ...(!stock ? [{ kind: 'partOutsideStock' as const, message: 'Pas de brut : saisir sa taille et sa position.' }] : []),
      ...(out.length ? [{ kind: 'partOutsideStock' as const, instances: out, message: `Des pièces (+ ${p.clampMargin} mm de bridage + ${p.toolDiameter} mm d’outil) dépassent du brut.` }] : []),
      ...gaps,
    ];
    return { instances, bbox, stock, ...none, violations: v, ...marks(v, p.pitch) };
  }
  const stock = project.stockRect;
  const chosen: Screw[] = project.manualScrews.map((k) => {
    const [i, j] = k.split(',').map(Number) as [number, number];
    return { i, j, x: i * p.pitch, y: j * p.pitch };
  });
  if (!stock) {
    const v: Violation[] = [{ kind: 'partOutsideStock', message: 'Pas de brut : saisir sa taille et sa position.' }, ...gaps];
    return { instances, bbox, stock: null, candidates: chosen, chosen, violations: v, quadrants: null, ...marks(v, p.pitch) };
  }
  const opts = stockOptions(p);
  const v = [...validateScrews(instances, stock, chosen, opts), ...gaps];
  return { instances, bbox, stock, candidates: chosen, chosen, violations: v, quadrants: quadrantCounts(stock, chosen), ...marks(v, p.pitch, outside(instances, stock, p.edgeMargin + p.toolDiameter)) };
}

/** Everything the screens show, from the stored project (cheap: no search). */
export function derive(project: PrepProject): Derived {
  const d = deriveRules(project);
  return { ...d, instanceIds: resolve(project, false).map((r) => r.id), parked: resolve(project, true) };
}

function deriveRules(project: PrepProject): Rules {
  const instances = resolveInstances(project);
  const b = layoutBBox(instances);
  const bbox = bboxEmpty(b) ? null : b;
  const clean = { badScrews: new Set<string>(), badInstances: new Set<number>() };
  if (project.layoutMode === 'manual') return deriveManual(project, instances, bbox);
  if (project.stockMode === 'free') {
    // A filled given stock stays as given; otherwise parts bbox + clamp margin.
    const stock = project.layoutMode === 'fill' && project.stockRect ? project.stockRect : bbox ? expandRect(rectOfBBox(bbox), project.params.clampMargin + project.params.toolDiameter) : null;
    return { instances, bbox, stock, candidates: [], chosen: [], violations: [], quadrants: null, ...clean };
  }
  const stock = project.stockRect;
  if (!stock) return { instances, bbox, stock: null, candidates: [], chosen: [], violations: [], quadrants: null, ...clean };
  const pitch = project.params.pitch;
  if (project.fixing.kind === 'none') {
    // No screw: parts must stay out of the clamp zone.
    const m = project.params.clampMargin;
    const out = outside(instances, stock, m + project.params.toolDiameter);
    const v: Violation[] = out.length ? [{ kind: 'partOutsideStock', instances: out, message: `Des pièces entrent dans la zone de bridage (${m} mm).` }] : [];
    return { instances, bbox, stock, candidates: [], chosen: [], violations: v, quadrants: null, ...marks(v, pitch) };
  }
  const opts = fixingOptions(project);
  const off = new Set(project.disabledScrews);
  const candidates = screwsInStock(instances, stock, opts);
  const chosen = candidates.filter((s) => !off.has(screwKey(s)));
  const violations = validateScrews(instances, stock, chosen, opts);
  return { instances, bbox, stock, candidates, chosen, violations, quadrants: quadrantCounts(stock, chosen), ...marks(violations, pitch) };
}

/** Gauge as made: a reused jig brings its own shape, and no support (it was printed for another stock). */
export function effectiveGauge(g: GaugeParams): GaugeParams {
  const e = g.existing;
  if (!e) return g;
  const { style, corner, thickness, holeDiameter, counterboreDiameter, counterboreDepth, cornerRelief } = e;
  return { ...g, style, corner, thickness, holeDiameter, counterboreDiameter, counterboreDepth, cornerRelief, support: false };
}

export const jigCorner = (project: Pick<PrepProject, 'gauge'>): Corner => (project.gauge.existing ?? project.gauge).corner;

const mod = (v: number, p: number): number => +((((v % p) + p) % p).toFixed(6));

/** Grid mode with a reused jig: where the stock reference corner may go, modulo the pitch. */
export function stockAnchor(project: Pick<PrepProject, 'gauge' | 'stockMode' | 'params'>): StockAnchor | null {
  const e = project.gauge.existing;
  if (!e || project.stockMode !== 'grid') return null;
  const p = project.params.pitch;
  const left = e.corner === 'bl' || e.corner === 'tl';
  const bottom = e.corner === 'bl' || e.corner === 'br';
  return { corner: e.corner, x: mod(left ? e.offsetX : -e.offsetX, p), y: mod(bottom ? e.offsetY : -e.offsetY, p) };
}

/** Stock position moved the least so its reference corner fits the anchor. */
export function snapToAnchor(r: Rect, a: StockAnchor, pitch: number): { x: number; y: number } {
  const cx = a.corner === 'bl' || a.corner === 'tl' ? 0 : r.w;
  const cy = a.corner === 'bl' || a.corner === 'br' ? 0 : r.h;
  const near = (v: number, an: number): number => +(an + Math.round((v - an) / pitch) * pitch).toFixed(6);
  return { x: near(r.x + cx, a.x) - cx, y: near(r.y + cy, a.y) - cy };
}

export function gaugeFor(project: PrepProject, stock: Rect | null): GaugeResult | null {
  if (!stock) return null;
  const g = effectiveGauge(project.gauge);
  const e = project.gauge.existing;
  if (project.stockMode === 'free') {
    const ref = {
      x: g.corner === 'bl' || g.corner === 'tl' ? stock.x : stock.x + stock.w,
      y: g.corner === 'bl' || g.corner === 'br' ? stock.y : stock.y + stock.h,
    };
    return freeGauge(ref, { corner: g.corner, thickness: g.thickness, cornerRelief: g.cornerRelief });
  }
  const placed = g.support ? resolveInstances(project).map(placedContours) : [];
  const holes = placed.flatMap(holeContours);
  const pitch = e ? e.pitch : project.params.pitch;
  const r = gridGauge(stock, {
    ...(holes.length
      ? {
          support: {
            holes,
            thickness: g.supportThickness,
            stockThickness: project.params.thickness,
            reliefMargin: g.reliefMargin,
            inset: g.supportInset,
            passScrews: deriveRules(project).chosen,
            keepOff: placed.flatMap(outerContours),
            keepOffDistance: project.params.toolDiameter / 2,
          },
        }
      : {}),
    ...(e ? { fit: { offsetX: e.offsetX, offsetY: e.offsetY, armX: e.armX, armY: e.armY } } : {}),
    pitchX: pitch,
    pitchY: pitch,
    corner: g.corner,
    style: g.style,
    thickness: g.thickness,
    holeDiameter: g.holeDiameter,
    counterboreDiameter: g.counterboreDiameter,
    counterboreDepth: g.counterboreDepth,
    cornerRelief: g.cornerRelief,
  });
  return e && e.pitch !== project.params.pitch ? { ...r, warnings: [`Patron fait pour un pas de ${e.pitch} mm, la grille est à ${project.params.pitch} mm : il ne se visse pas.`, ...r.warnings] } : r;
}
