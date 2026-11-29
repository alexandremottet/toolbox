// Full backup and single project files (prep format, not the CNC .cncproj.json).
import { linkShared, normalizePrepData, normalizeProject } from './normalize';
import type { PrepData, PrepProject } from './types';

const ALL = 'cnc-prep-data';
const ONE = 'cnc-prep-project';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export const exportAll = (d: PrepData): string => JSON.stringify({ kind: ALL, version: 1, data: d }, null, 2);

export const exportProject = (p: PrepProject): string => JSON.stringify({ kind: ONE, version: 1, project: p }, null, 2);

function read(text: string, kind: string): Record<string, unknown> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('fichier JSON illisible');
  }
  if (!isObj(raw) || raw.kind !== kind || raw.version !== 1) throw new Error(kind === ALL ? 'pas une sauvegarde Prépa CNC' : 'pas un projet Prépa CNC');
  return raw;
}

/** Untrusted backup → normalized data; throws on a foreign file. */
export function parseAll(text: string): PrepData {
  const raw = read(text, ALL);
  if (!isObj(raw.data) || raw.data.version !== 1) throw new Error('sauvegarde sans données');
  return normalizePrepData(raw.data);
}

/** Untrusted project file → normalized project; throws on a foreign file. */
export function parseProject(text: string): PrepProject {
  const p = normalizeProject(read(text, ONE).project);
  if (!p) throw new Error('projet invalide');
  return p;
}

/** Replaces the project with the same id, else appends it. */
export function mergeProject(d: PrepData, p: PrepProject): PrepData {
  const has = d.projects.some((x) => x.id === p.id);
  return linkShared({ ...d, projects: has ? d.projects.map((x) => (x.id === p.id ? p : x)) : [...d.projects, p] });
}
