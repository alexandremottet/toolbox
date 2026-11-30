import { newId } from '@toolbox/cnc-core';
import { type Job, type JobComparison, type Screw, type SharedDrilling, type SharedMode, compareJobs, sharedDrilling } from '@toolbox/cnc-stock';
import { defaultFixing, type PrepProject, type StockParams } from '../data';
import { derive, fixingOptions, screwKey } from './derive';
import { buildPointing, pointingAnchor, pointingKey } from './program';

/** Grid job of a project: placed instances, its stock and the screws derive chose. */
export function jobOf(p: PrepProject): Job {
  const d = derive(p);
  return { instances: d.instances, stock: d.stock, screws: d.chosen };
}

/** Screw rules as derive applies them; a no-screw fixing is checked with the full rules. */
const rulesOf = (p: PrepProject) => fixingOptions(p.fixing.kind === 'none' ? { ...p, fixing: defaultFixing() } : p);

export const compareProjects = (a: PrepProject, b: PrepProject): JobComparison => compareJobs(jobOf(a), jobOf(b), { a: rulesOf(a), b: rulesOf(b) });

export const sharedFor = (a: PrepProject, b: PrepProject, mode: SharedMode): SharedDrilling => sharedDrilling(jobOf(a), jobOf(b), { a: rulesOf(a), b: rulesOf(b) }, mode);

const PARAM_LABELS: [keyof StockParams, string][] = [
  ['pitch', 'Pas de grille'],
  ['headDiameter', 'Ø tête de vis'],
  ['screwMargin', 'Marge vis'],
  ['edgeMargin', 'Marge au bord'],
  ['partGap', 'Écart entre pièces'],
  ['minTotal', 'Vis minimum'],
  ['minPerQuadrant', 'Vis par quart'],
  ['thickness', 'Épaisseur du brut'],
  ['screwFootprint', 'Emprise vis'],
  ['toolDiameter', 'Ø outil'],
  ['clampMargin', 'Zone de bridage'],
];

/** Stock params that differ, labelled. */
export function paramsDiff(a: PrepProject, b: PrepProject): { label: string; a: string; b: string }[] {
  const show = (v: unknown) => (v === null ? 'auto' : String(v));
  const out = PARAM_LABELS.flatMap(([k, label]) => (a.params[k] === b.params[k] ? [] : [{ label, a: show(a.params[k]), b: show(b.params[k]) }]));
  if (a.fixing.kind !== b.fixing.kind) out.push({ label: 'Fixation', a: a.fixing.kind, b: b.fixing.kind });
  return out;
}

/** Same jig pieces: same stock rect, same pitch and same gauge params. */
export function sameGauge(a: PrepProject, b: PrepProject, c: JobComparison): boolean {
  return !!c.sameSize && !!c.samePosition && a.params.pitch === b.params.pitch && JSON.stringify(a.gauge) === JSON.stringify(b.gauge);
}

/** Writes the screw set so derive yields exactly it; pointing marked stale, or replaced by `pointing`. */
export function withScrews(p: PrepProject, screws: Screw[], otherId: string, pointing: PrepProject['templates'][number] | null, key = ''): PrepProject {
  const keys = new Set(screws.map(screwKey));
  const q: PrepProject = { ...p, fixing: p.fixing.kind === 'none' ? defaultFixing() : p.fixing, sharedWith: { projectId: otherId, sameDrilling: true } };
  const next: PrepProject =
    q.layoutMode === 'manual'
      ? { ...q, manualScrews: [...keys] }
      : { ...q, disabledScrews: derive({ ...q, disabledScrews: [] }).candidates.map(screwKey).filter((k) => !keys.has(k)) };
  if (!pointing) return { ...next, pointing: { ...next.pointing, sourceKey: '' } };
  return {
    ...next,
    templates: [...next.templates.filter((t) => t.id !== next.pointing.templateId), pointing],
    pointing: { ...next.pointing, templateId: pointing.id, sourceKey: key },
  };
}

/** Both projects get the shared screws; with `program`, one pointing program built from A, a copy in each. */
export function applyShared(a: PrepProject, b: PrepProject, screws: Screw[], program: boolean): [PrepProject, PrepProject] {
  const anchor = pointingAnchor(a, derive(a).stock);
  const t = program ? buildPointing(a, screws, anchor) : null;
  const key = pointingKey(screws, anchor);
  return [withScrews(a, screws, b.id, t, key), withScrews(b, screws, a.id, t && { ...t, id: newId() }, key)];
}
