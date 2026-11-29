import { type PointingMeta, type Template, type TemplateOrigin, compile, defaultSettings, exportProgramFile, exportProjectFile, paramValues, parseProgramFile, type Project } from '@toolbox/cnc-core';
import { type Rect, type Vec2, pointingTemplate } from '@toolbox/cnc-stock';
import type { PrepProject } from '../data';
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

export function buildPointing(project: PrepProject, screws: Vec2[]): Template {
  const p = project.pointing;
  return pointingTemplate(screws, {
    name: 'Pointage vis brut',
    thickness: project.params.thickness,
    overshoot: p.overshoot,
    drillDiameter: p.drillDiameter,
    referenceHole: { i: p.refI, j: p.refJ },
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
  const meta: PointingMeta = {
    refHole: { i: pt.refI, j: pt.refJ },
    thickness: p.params.thickness,
    stock: stock ? { x: stock.x, y: stock.y, w: stock.w, h: stock.h } : { x: 0, y: 0, w: 0, h: 0 },
    screws: screws.map((s) => ({ x: s.x, y: s.y })),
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
