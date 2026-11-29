// Two jobs on one stock: hole-by-hole comparison and a shared drilling (same screw set for both).
import type { Rect } from '../geometry';
import type { Instance } from '../layout';
import { type Screw, type StockOptions, type Violation, resolveStockOptions, screwsInStock, validateScrews } from '../stock';

/** One prep job in the grid frame: placed (not parked) instances, its stock and its chosen screws. */
export interface Job {
  instances: Instance[];
  stock: Rect | null;
  screws: Screw[];
}

/** Each job keeps its own rules. */
export interface JobOptions {
  a?: StockOptions;
  b?: StockOptions;
}

export interface ParamDiff {
  key: keyof StockOptions;
  a: unknown;
  b: unknown;
}

/** A grid hole inside either stock: screwed by A / B, usable by A / B (clear of parts, fits the stock). */
export interface HoleCheck extends Screw {
  usedA: boolean;
  usedB: boolean;
  validA: boolean;
  validB: boolean;
}

export interface JobComparison {
  /** Same grid pitch; nothing can be shared otherwise. */
  compatible: boolean;
  paramDiffs: ParamDiff[];
  /** null when a stock is missing. */
  sameSize: boolean | null;
  samePosition: boolean | null;
  holes: HoleCheck[];
  common: Screw[];
  onlyA: Screw[];
  onlyB: Screw[];
  /** Holes usable by both jobs. */
  validBoth: Screw[];
  notes: string[];
}

const EPS = 1e-6;
const near = (a: number, b: number): boolean => Math.abs(a - b) < EPS;
const key = (s: { i: number; j: number }): string => `${s.i},${s.j}`;
const plain = (h: Screw): Screw => ({ i: h.i, j: h.j, x: h.x, y: h.y });

const DIFF_KEYS: (keyof StockOptions)[] = ['pitchX', 'pitchY', 'headDiameter', 'screwMargin', 'edgeMargin', 'minTotal', 'minPerQuadrant', 'screwsInPartHoles', 'strictQuadrants', 'maxStock', 'screwFootprint', 'toolDiameter'];

/** Stock option keys whose resolved values differ. */
export function paramDiffs(a: StockOptions = {}, b: StockOptions = {}): ParamDiff[] {
  const ra = resolveStockOptions(a);
  const rb = resolveStockOptions(b);
  return DIFF_KEYS.flatMap((k) => (JSON.stringify(ra[k]) === JSON.stringify(rb[k]) ? [] : [{ key: k, a: ra[k], b: rb[k] }]));
}

/** Grid holes whose centre lies in the rect. */
function holesIn(r: Rect, px: number, py: number): Screw[] {
  const out: Screw[] = [];
  for (let i = Math.ceil(r.x / px - EPS); i <= Math.floor((r.x + r.w) / px + EPS); i++)
    for (let j = Math.ceil(r.y / py - EPS); j <= Math.floor((r.y + r.h) / py + EPS); j++) out.push({ i, j, x: i * px, y: j * py });
  return out;
}

/** Same stock size / position, then every grid hole of the stock(s): used and usable by each job. */
export function compareJobs(a: Job, b: Job, opts: JobOptions = {}): JobComparison {
  const oa = resolveStockOptions(opts.a);
  const ob = resolveStockOptions(opts.b);
  const compatible = near(oa.pitchX, ob.pitchX) && near(oa.pitchY, ob.pitchY);
  const both = a.stock && b.stock ? { sa: a.stock, sb: b.stock } : null;
  const sameSize = both ? near(both.sa.w, both.sb.w) && near(both.sa.h, both.sb.h) : null;
  const samePosition = both ? near(both.sa.x, both.sb.x) && near(both.sa.y, both.sb.y) : null;
  const validA = new Set(a.stock ? screwsInStock(a.instances, a.stock, oa).map(key) : []);
  const validB = new Set(b.stock && compatible ? screwsInStock(b.instances, b.stock, ob).map(key) : []);
  const usedA = new Set(a.screws.map(key));
  const usedB = new Set(compatible ? b.screws.map(key) : []);
  const all = new Map<string, Screw>();
  for (const h of [...(a.stock ? holesIn(a.stock, oa.pitchX, oa.pitchY) : []), ...(b.stock && compatible ? holesIn(b.stock, ob.pitchX, ob.pitchY) : []), ...a.screws, ...(compatible ? b.screws : [])])
    all.set(key(h), plain(h));
  const holes: HoleCheck[] = [...all.values()]
    .sort((p, q) => p.j - q.j || p.i - q.i)
    .map((h) => ({ ...h, usedA: usedA.has(key(h)), usedB: usedB.has(key(h)), validA: validA.has(key(h)), validB: validB.has(key(h)) }));
  const notes: string[] = [];
  if (!compatible) notes.push(`Pas de grille différent (${oa.pitchX} / ${ob.pitchX} mm) : rien ne peut être mis en commun.`);
  if (!both) notes.push('Un des deux jobs n’a pas de brut.');
  else {
    if (!sameSize) notes.push(`Tailles de brut différentes : ${both.sa.w} × ${both.sa.h} / ${both.sb.w} × ${both.sb.h} mm.`);
    if (!samePosition) notes.push(`Positions de brut différentes : (${both.sa.x}, ${both.sa.y}) / (${both.sb.x}, ${both.sb.y}).`);
  }
  return {
    compatible,
    paramDiffs: paramDiffs(opts.a, opts.b),
    sameSize,
    samePosition,
    holes,
    common: holes.filter((h) => h.usedA && h.usedB).map(plain),
    onlyA: holes.filter((h) => h.usedA && !h.usedB).map(plain),
    onlyB: holes.filter((h) => h.usedB && !h.usedA).map(plain),
    validBoth: holes.filter((h) => h.validA && h.validB).map(plain),
    notes,
  };
}

/** used = screws either job uses today that both can take; all = every hole valid for both. */
export type SharedMode = 'used' | 'all';

export interface SharedDrilling {
  /** Same stock, same screws and every rule of both jobs met. */
  ok: boolean;
  screws: Screw[];
  violationsA: Violation[];
  violationsB: Violation[];
  notes: string[];
}

/** One screw set for both jobs (same stock size and position only), checked against each job's rules. */
export function sharedDrilling(a: Job, b: Job, opts: JobOptions = {}, mode: SharedMode = 'used'): SharedDrilling {
  const c = compareJobs(a, b, opts);
  const none = (note: string): SharedDrilling => ({ ok: false, screws: [], violationsA: [], violationsB: [], notes: [note] });
  if (!c.compatible) return none(c.notes[0]!);
  if (!a.stock || !b.stock) return none('Un des deux jobs n’a pas de brut.');
  if (!c.sameSize || !c.samePosition) return none('Même perçage impossible : les bruts n’ont pas la même taille ou la même position.');
  const screws = c.holes.filter((h) => h.validA && h.validB && (mode === 'all' || h.usedA || h.usedB)).map(plain);
  const violationsA = validateScrews(a.instances, a.stock, screws, opts.a);
  const violationsB = validateScrews(b.instances, b.stock, screws, opts.b);
  const ok = violationsA.length === 0 && violationsB.length === 0;
  const dropped = c.holes.filter((h) => (h.usedA || h.usedB) && !(h.validA && h.validB)).length;
  const notes = [`${screws.length} vis communes.`, ...(mode === 'used' && dropped ? [`${dropped} vis utilisées par un seul job écartées (non valides pour l’autre).`] : [])];
  return { ok, screws, violationsA, violationsB, notes };
}
