import { newId } from '../id';
import type { CncData, PointingMeta, Template } from '../types';

export type PointingDecision = 'keep' | 'replace' | 'both';

export type PointingImport =
  | { status: 'added' | 'replaced' | 'kept' | 'both'; data: CncData; templateId: string }
  | { status: 'conflict'; data: CncData; existing: Template };

/** Pointing still linked to its Prépa project (the last import of it). */
export function linkedPointing(data: CncData, projectId: string): Template | undefined {
  return data.pointings.find((p) => p.origin?.projectId === projectId && p.importedAt !== undefined);
}

/** Edited in the CNC app since it was imported. */
export const pointingEdited = (t: Template): boolean => t.importedAt === undefined || t.updatedAt !== t.importedAt;

export const BOTH_SUFFIX = ' (Prépa)';

/** Unedited copy of the same Prépa project replaced (id kept for key bindings); edited one = conflict unless `decision`. */
export function importPointing(
  data: CncData,
  t: Template,
  meta?: PointingMeta,
  decision?: PointingDecision,
  now = Date.now(),
): PointingImport {
  const incoming: Template = { ...t, id: t.id === '__proto__' ? newId() : t.id, kind: 'pointing', updatedAt: now, importedAt: now };
  const withMeta = (d: CncData, tid: string): CncData => {
    const pointingMeta = { ...d.pointingMeta };
    if (meta) pointingMeta[tid] = meta;
    else delete pointingMeta[tid];
    return { ...d, pointingMeta };
  };
  const existing = incoming.origin ? linkedPointing(data, incoming.origin.projectId) : undefined;
  const add = (tpl: Template, status: 'added' | 'both', base: CncData): PointingImport => {
    const free = !base.pointings.some((p) => p.id === tpl.id);
    const placed = free ? tpl : { ...tpl, id: newId() };
    return { status, templateId: placed.id, data: withMeta({ ...base, pointings: [...base.pointings, placed] }, placed.id) };
  };
  if (!existing) return add(incoming, 'added', data);
  const replace = (): PointingImport => {
    const next = { ...incoming, id: existing.id };
    return {
      status: 'replaced',
      templateId: existing.id,
      data: withMeta({ ...data, pointings: data.pointings.map((p) => (p.id === existing.id ? next : p)) }, existing.id),
    };
  };
  if (!pointingEdited(existing)) return replace();
  switch (decision) {
    case 'replace':
      return replace();
    case 'keep':
      return { status: 'kept', templateId: existing.id, data };
    case 'both': {
      const { importedAt: _unlinked, ...detached } = existing;
      const base = { ...data, pointings: data.pointings.map((p) => (p.id === existing.id ? detached : p)) };
      return add({ ...incoming, id: newId(), name: `${incoming.name}${BOTH_SUFFIX}` }, 'both', base);
    }
    default:
      return { status: 'conflict', data, existing };
  }
}

/** Removes a pointing and its meta. */
export function deletePointing(data: CncData, templateId: string): CncData {
  const pointingMeta = { ...data.pointingMeta };
  delete pointingMeta[templateId];
  return { ...data, pointings: data.pointings.filter((p) => p.id !== templateId), pointingMeta };
}
