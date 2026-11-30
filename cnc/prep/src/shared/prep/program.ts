import { type PointingMeta, type Template, type TemplateOrigin, compile, defaultSettings, exportProgramFile, exportProjectFile, paramValues, parseProgramFile, type Project } from '@toolbox/cnc-core';
import { type Rect, type Vec2, pointingTemplate } from '@toolbox/cnc-stock';
import type { PrepProject } from '../data';
import { gaugeFor } from './derive';
import type { Screw } from '@toolbox/cnc-stock';

/** Preview settings: defaultSettings alone has no known machine home, which the compiler rejects. */
export const previewSettings = () => ({ ...defaultSettings(), machineHome: { x: 0, y: 0, measured: false } });

export interface NcResult {
  gcode: string;
  errors: string[];
}

export function compileNc(t: Template): NcResult {
  const r = compile(t.graph, previewSettings(), { params: t.params, values: paramValues(t.params) });
  return { gcode: r.gcode, errors: r.errors.map((e) => e.message) };
}

export const screwsSignature = (screws: Screw[]): string =>
  screws
    .map((s) => `${s.i},${s.j}`)
    .sort()
    .join(';');

/** Work origin of the grid programs: the hole at the jig corner (jig screw column × row), present or not; plan (0, 0) otherwise. */
export function pointingAnchor(project: PrepProject, stock: Rect | null): Vec2 {
  const g = project.stockMode === 'grid' ? gaugeFor(project, stock) : null;
  return g && g.holeColumnX !== null && g.holeRowY !== null ? { x: g.holeColumnX, y: g.holeRowY } : { x: 0, y: 0 };
}

/** Stock corner the jig locates, from the pointing origin (work coordinates once the origin is set on the jig corner hole). */
export function stockCornerFromAnchor(project: PrepProject, stock: Rect | null): Vec2 | null {
  if (!stock) return null;
  const a = pointingAnchor(project, stock);
  const c = project.gauge.corner;
  const x = c === 'bl' || c === 'tl' ? stock.x : stock.x + stock.w;
  const y = c === 'bl' || c === 'br' ? stock.y : stock.y + stock.h;
  return { x: x - a.x, y: y - a.y };
}

const from = (o: Vec2) => (v: Vec2): Vec2 => ({ x: v.x - o.x, y: v.y - o.y });

/** Screws and jig anchor the stored program was built from. */
export const pointingKey = (screws: Screw[], anchor: Vec2): string => `${screwsSignature(screws)}@${anchor.x},${anchor.y}`;

export function buildPointing(project: PrepProject, screws: Vec2[], anchor: Vec2): Template {
  const p = project.pointing;
  return pointingTemplate(screws.map(from(anchor)), {
    name: 'Pointage vis brut',
    thickness: project.params.thickness,
    depth: p.depth,
    drillDiameter: p.drillDiameter,
    origin: 'current',
  });
}

/** The prep project as a cnc-core project: its templates, stable id, same name. */
export function toCncProject(p: PrepProject): Project {
  return { id: p.id, name: p.name, notes: p.notes, templates: p.templates, createdAt: p.createdAt, updatedAt: Date.now() };
}

export const cncProjectFile = (p: PrepProject): string => exportProjectFile(toCncProject(p));

const originOf = (p: PrepProject, generatedAt: number, sourceKey: string): TemplateOrigin => ({ app: 'prep', projectId: p.id, projectName: p.name, generatedAt, sourceKey });

/** Pointing program file for the CNC app: kind 'pointing', origin and meta (stock, screws, reference hole). */
export function pointingProgramFile(p: PrepProject, t: Template, screws: Vec2[], stock: Rect | null): string {
  const pt = p.pointing;
  const rel = from(pointingAnchor(p, stock));
  const meta: PointingMeta = {
    refHole: { i: pt.refI, j: pt.refJ },
    thickness: p.params.thickness,
    stock: stock ? { ...rel(stock), w: stock.w, h: stock.h } : { x: 0, y: 0, w: 0, h: 0 },
    screws: screws.map(rel),
    pitch: p.params.pitch,
  };
  return exportProgramFile({ ...t, kind: 'pointing', origin: originOf(p, pt.generatedAt || t.updatedAt, pt.sourceKey) }, meta);
}

/** Normal program file (no pointing kind), origin = this prep project. */
export function programFile(p: PrepProject, t: Template): string {
  const { kind: _k, ...program } = t;
  return exportProgramFile({ ...program, origin: originOf(p, t.updatedAt, '') });
}

/** Adds a program file to the project, replacing the program with the same id; throws a French Error. */
export function importProgramFile(p: PrepProject, text: string): { project: PrepProject; replaced: boolean } {
  const { kind: _k, ...program } = parseProgramFile(text).program;
  const replaced = p.templates.some((t) => t.id === program.id);
  const templates = replaced ? p.templates.map((t) => (t.id === program.id ? program : t)) : [...p.templates, program];
  return { project: { ...p, templates }, replaced };
}
