import { normalizeData } from '@toolbox/cnc-core';
import type { Contour } from '@toolbox/cnc-stock';
import { defaultFixing, defaultGaugeParams, defaultPointingParams, defaultStockParams } from './defaults';
import type { Corner, ExistingGauge, Fixing, GaugeParams, PartInfo, PointingParams, PrepData, PrepInstance, PrepPart, PrepProject, StockParams } from './types';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const fin = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const num = (v: unknown, d: number, min = -1e6, max = 1e6): number => {
  const n = fin(v);
  return n === undefined ? d : Math.min(max, Math.max(min, n));
};
const str = (v: unknown, d: string): string => (typeof v === 'string' ? v : d);
/** Optional number: null when missing, non-finite or out of range. */
const opt = (v: unknown, min: number, max: number): number | null => {
  const n = fin(v);
  return n === undefined || n < min || n > max ? null : n;
};
const id = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined);
const MAX_POINTS = 200_000;

function contours(v: unknown): Contour[] {
  let budget = MAX_POINTS;
  const out: Contour[] = [];
  for (const c of arr(v)) {
    const pts: Contour = [];
    for (const p of arr(c)) {
      if (!isObj(p)) continue;
      const x = fin(p.x);
      const y = fin(p.y);
      if (x !== undefined && y !== undefined && budget-- > 0) pts.push({ x, y });
    }
    if (pts.length >= 3) out.push(pts);
  }
  return out;
}

function info(v: unknown): PartInfo | undefined {
  if (!isObj(v)) return undefined;
  const ignored: Record<string, number> = {};
  if (isObj(v.ignored)) for (const [k, n] of Object.entries(v.ignored)) if (fin(n) !== undefined) ignored[k] = n as number;
  return { units: str(v.units, ''), ignored, openChains: num(v.openChains, 0, 0) };
}

function part(raw: unknown): PrepPart | undefined {
  if (!isObj(raw)) return undefined;
  const pid = id(raw.id);
  const cs = contours(raw.contours);
  if (!pid || !cs.length) return undefined;
  const inf = info(raw.info);
  const o = isObj(raw.origin) ? { x: fin(raw.origin.x), y: fin(raw.origin.y) } : null;
  return {
    id: pid,
    name: str(raw.name, 'Pièce'),
    kind: raw.kind === 'rect' || raw.kind === 'step' ? raw.kind : 'dxf',
    contours: cs,
    quantity: Math.round(num(raw.quantity, 1, 0, 10_000)),
    ...(inf ? { info: inf } : {}),
    ...(o && o.x !== undefined && o.y !== undefined ? { origin: { x: o.x, y: o.y } } : {}),
    ...(fin(raw.thickness) !== undefined && (raw.thickness as number) > 0 ? { thickness: raw.thickness as number } : {}),
  };
}

function instance(raw: unknown, parts: Set<string>): PrepInstance | undefined {
  if (!isObj(raw)) return undefined;
  const iid = id(raw.id);
  const partId = id(raw.partId);
  if (!iid || !partId || !parts.has(partId)) return undefined;
  return { id: iid, partId, x: num(raw.x, 0), y: num(raw.y, 0), rotation: num(raw.rotation, 0, -3600, 3600), ...(raw.parked === true ? { parked: true } : {}) };
}

function stockParams(raw: unknown): StockParams {
  const r = isObj(raw) ? raw : {};
  const d = defaultStockParams();
  return {
    pitch: num(r.pitch, d.pitch, 1, 1000),
    headDiameter: num(r.headDiameter, d.headDiameter, 0, 200),
    screwMargin: num(r.screwMargin, d.screwMargin, 0, 200),
    edgeMargin: num(r.edgeMargin, d.edgeMargin, 0, 200),
    partGap: num(r.partGap, d.partGap, 0, 200),
    minTotal: Math.round(num(r.minTotal, d.minTotal, 0, 1000)),
    minPerQuadrant: Math.round(num(r.minPerQuadrant, d.minPerQuadrant, 0, 1000)),
    thickness: num(r.thickness, d.thickness, 0.1, 500),
    maxW: num(r.maxW, d.maxW, 1, 100_000),
    maxH: num(r.maxH, d.maxH, 1, 100_000),
    clampMargin: num(r.clampMargin, d.clampMargin, 0, 500),
    refX: num(r.refX, d.refX),
    refY: num(r.refY, d.refY),
    screwFootprint: opt(r.screwFootprint, 0.1, 500),
    toolDiameter: num(r.toolDiameter, d.toolDiameter, 0, 50),
    blockOverlap: typeof r.blockOverlap === 'boolean' ? r.blockOverlap : d.blockOverlap,
    fillW: num(r.fillW, d.fillW, 1, 100_000),
    fillH: num(r.fillH, d.fillH, 1, 100_000),
    fillX: opt(r.fillX, -1e6, 1e6),
    fillY: opt(r.fillY, -1e6, 1e6),
    fillTarget: r.fillTarget === true,
  };
}

const CORNERS: Corner[] = ['bl', 'br', 'tl', 'tr'];

function gaugeParams(raw: unknown): GaugeParams {
  const r = isObj(raw) ? raw : {};
  const d = defaultGaugeParams();
  return {
    style: r.style === 'twoStops' ? 'twoStops' : 'L',
    corner: CORNERS.includes(r.corner as Corner) ? (r.corner as Corner) : d.corner,
    thickness: num(r.thickness, d.thickness, 1, 100),
    holeDiameter: num(r.holeDiameter, d.holeDiameter, 0.5, 50),
    counterboreDiameter: num(r.counterboreDiameter, d.counterboreDiameter, 0.5, 80),
    counterboreDepth: num(r.counterboreDepth, d.counterboreDepth, 0, 100),
    cornerRelief: num(r.cornerRelief, d.cornerRelief, 0, 50),
    // Projects saved before the support existed keep their jig as it was.
    support: r.support === true,
    supportThickness: num(r.supportThickness, d.supportThickness, 1, 100),
    reliefMargin: num(r.reliefMargin, d.reliefMargin, 0, 20),
    supportInset: num(r.supportInset, d.supportInset, 0, 20),
    existing: existingGauge(r.existing),
  };
}

/** Projects saved before reusing a jig existed make a new one (null). */
function existingGauge(raw: unknown): ExistingGauge | null {
  if (!isObj(raw)) return null;
  const d = defaultGaugeParams();
  const offsetX = fin(raw.offsetX);
  const offsetY = fin(raw.offsetY);
  if (offsetX === undefined || offsetY === undefined) return null;
  const source = raw.source === 'project' ? 'project' : 'manual';
  return {
    source,
    projectId: source === 'project' ? (id(raw.projectId) ?? null) : null,
    projectName: str(raw.projectName, ''),
    style: raw.style === 'twoStops' ? 'twoStops' : 'L',
    corner: CORNERS.includes(raw.corner as Corner) ? (raw.corner as Corner) : d.corner,
    pitch: num(raw.pitch, defaultStockParams().pitch, 1, 1000),
    thickness: num(raw.thickness, d.thickness, 1, 100),
    holeDiameter: num(raw.holeDiameter, d.holeDiameter, 0.5, 50),
    counterboreDiameter: num(raw.counterboreDiameter, d.counterboreDiameter, 0.5, 80),
    counterboreDepth: num(raw.counterboreDepth, d.counterboreDepth, 0, 100),
    cornerRelief: num(raw.cornerRelief, d.cornerRelief, 0, 50),
    offsetX: num(offsetX, 0, -1000, 1000),
    offsetY: num(offsetY, 0, -1000, 1000),
    armX: num(raw.armX, 200, 1, 10_000),
    armY: num(raw.armY, 200, 1, 10_000),
  };
}

function pointingParams(raw: unknown, templateIds: Set<string>): PointingParams {
  const r = isObj(raw) ? raw : {};
  const d = defaultPointingParams();
  const tid = id(r.templateId);
  return {
    depth: num(r.depth, d.depth, 0.1, 501),
    drillDiameter: num(r.drillDiameter, d.drillDiameter, 0.5, 50),
    endX: opt(r.endX, -1e6, 1e6),
    endY: opt(r.endY, -1e6, 1e6),
    refI: Math.round(num(r.refI, d.refI, -1000, 1000)),
    refJ: Math.round(num(r.refJ, d.refJ, -1000, 1000)),
    templateId: tid && templateIds.has(tid) ? tid : null,
    sourceKey: str(r.sourceKey, ''),
    generatedAt: num(r.generatedAt, d.generatedAt, 0, 1e15),
  };
}

const KINDS: Fixing['kind'][] = ['full', 'few', 'none'];

function fixing(raw: unknown): Fixing {
  const r = isObj(raw) ? raw : {};
  const d = defaultFixing();
  return {
    kind: KINDS.includes(r.kind as Fixing['kind']) ? (r.kind as Fixing['kind']) : d.kind,
    minTotal: Math.round(num(r.minTotal, d.minTotal, 0, 1000)),
    variantId: str(r.variantId, '').slice(0, 16),
    label: str(r.label, '').slice(0, 120),
  };
}

const holeKeys = (v: unknown): string[] => [...new Set(arr(v).filter((s): s is string => typeof s === 'string' && /^-?\d+,-?\d+$/.test(s)))];

function rect(v: unknown): PrepProject['stockRect'] {
  if (!isObj(v)) return null;
  const x = fin(v.x);
  const y = fin(v.y);
  const w = fin(v.w);
  const h = fin(v.h);
  return x === undefined || y === undefined || w === undefined || h === undefined || w <= 0 || h <= 0 ? null : { x, y, w, h };
}

/** Templates go through the cnc-core normalizer (the same one used for project files). */
const templates = (v: unknown) => normalizeData({ version: 1, library: arr(v), projects: [] }).library;

/** One stored project, untrusted; sharedWith is checked against the other projects by linkShared. */
export function normalizeProject(raw: unknown): PrepProject | undefined {
  if (!isObj(raw)) return undefined;
  const pid = id(raw.id);
  if (!pid) return undefined;
  const now = Date.now();
  const parts = arr(raw.parts).flatMap((p) => part(p) ?? []);
  const partIds = new Set(parts.map((p) => p.id));
  const tpls = templates(raw.templates);
  return {
    id: pid,
    name: str(raw.name, 'Sans nom'),
    notes: str(raw.notes, ''),
    createdAt: num(raw.createdAt, now, 0, 1e15),
    updatedAt: num(raw.updatedAt, now, 0, 1e15),
    parts,
    instances: arr(raw.instances).flatMap((i) => instance(i, partIds) ?? []),
    stockMode: raw.stockMode === 'free' ? 'free' : 'grid',
    layoutMode: raw.layoutMode === 'fill' || raw.layoutMode === 'manual' ? raw.layoutMode : 'quantity',
    stockRect: rect(raw.stockRect),
    disabledScrews: holeKeys(raw.disabledScrews),
    manualScrews: holeKeys(raw.manualScrews),
    fixing: fixing(raw.fixing),
    params: stockParams(raw.params),
    gauge: gaugeParams(raw.gauge),
    pointing: pointingParams(raw.pointing, new Set(tpls.map((t) => t.id))),
    templates: tpls,
    ...(isObj(raw.sharedWith) && id(raw.sharedWith.projectId) ? { sharedWith: { projectId: raw.sharedWith.projectId as string, sameDrilling: raw.sharedWith.sameDrilling === true } } : {}),
  };
}

/** Drops sharedWith links to a missing project or to itself. */
export function linkShared(d: PrepData): PrepData {
  const ids = new Set(d.projects.map((p) => p.id));
  return {
    ...d,
    projects: d.projects.map((p) => {
      if (!p.sharedWith || (ids.has(p.sharedWith.projectId) && p.sharedWith.projectId !== p.id)) return p;
      const { sharedWith: _, ...rest } = p;
      return rest;
    }),
  };
}

/** Validates untrusted stored data; never throws, returns what is usable. */
export function normalizePrepData(raw: unknown): PrepData {
  if (!isObj(raw) || raw.version !== 1) return { version: 1, projects: [] };
  const seen = new Set<string>();
  const projects = arr(raw.projects).flatMap((p) => {
    const q = normalizeProject(p);
    if (!q || seen.has(q.id)) return [];
    seen.add(q.id);
    return [q];
  });
  return linkShared({ version: 1, projects });
}
