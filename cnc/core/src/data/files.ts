import type { CncData, PointingMeta, Project, Template } from '../types';
import { isObj, normalizePointingMeta, normalizeProject, normalizeTemplate } from './normalize';

export const PROJECT_FILE_KIND = 'cnc-project';

/** Serializes one project as a standalone file. */
export function exportProjectFile(project: Project): string {
  return JSON.stringify({ kind: PROJECT_FILE_KIND, version: 1, project }, null, 2);
}

/** Validates an untrusted project file with the same normalizer as normalizeData; throws a French Error. */
export function parseProjectFile(text: string): Project {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('Fichier projet invalide : JSON illisible.');
  }
  if (!isObj(raw) || raw.kind !== PROJECT_FILE_KIND) throw new Error('Fichier projet invalide : ce n’est pas un projet CNC.');
  if (raw.version !== 1) throw new Error('Fichier projet invalide : version non prise en charge.');
  const project = normalizeProject(raw.project);
  if (!project) throw new Error('Fichier projet invalide : projet manquant ou sans identifiant.');
  return project;
}

/** Replaces the project with the same id, else appends it. */
export function importProject(data: CncData, project: Project): CncData {
  const exists = data.projects.some((p) => p.id === project.id);
  return { ...data, projects: exists ? data.projects.map((p) => (p.id === project.id ? project : p)) : [...data.projects, project] };
}

/* ---------- program files (exchanged with Prépa CNC) ---------- */

export const PROGRAM_FILE_KIND = 'cnc-program';
export const PROGRAM_FILE_EXT = '.cncprog.json';

export interface ProgramFile {
  program: Template;
  meta?: PointingMeta;
}

/** Serializes one program (and its pointing meta) as a standalone file; local import state is left out. */
export function exportProgramFile(t: Template, meta?: PointingMeta): string {
  const { importedAt: _local, ...program } = t;
  return JSON.stringify({ kind: PROGRAM_FILE_KIND, version: 1, program, ...(meta ? { meta } : {}) }, null, 2);
}

/** Validates an untrusted program file with the template normalizer; throws a French Error. */
export function parseProgramFile(text: string): ProgramFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('Fichier programme invalide : JSON illisible.');
  }
  if (!isObj(raw) || raw.kind !== PROGRAM_FILE_KIND) throw new Error('Fichier programme invalide : ce n’est pas un programme CNC.');
  if (raw.version !== 1) throw new Error('Fichier programme invalide : version non prise en charge.');
  const t = normalizeTemplate(raw.program);
  if (!t) throw new Error('Fichier programme invalide : programme manquant ou sans identifiant.');
  const { importedAt: _ignored, ...program } = t;
  const meta = program.kind === 'pointing' ? normalizePointingMeta(raw.meta) : undefined;
  return meta ? { program, meta } : { program };
}

/** Adds a program to the library, replacing the one with the same id. */
export function importLibraryProgram(data: CncData, t: Template): { data: CncData; replaced: boolean } {
  const { kind: _k, importedAt: _i, ...program } = t;
  const replaced = data.library.some((x) => x.id === program.id);
  const library = replaced ? data.library.map((x) => (x.id === program.id ? program : x)) : [...data.library, program];
  return { data: { ...data, library }, replaced };
}
