import { type BBox, type Instance, type Vec2, boxesClash, effectiveGap, freeSpot, instanceBBox, rectContains, rectOfBBox, slideMove } from '@toolbox/cnc-stock';
import { newId } from '@toolbox/cnc-core';
import type { PrepInstance, PrepPart, PrepProject } from '../data';
import { toStockPart } from './derive';

const asInstance = (i: PrepInstance, parts: PrepPart[]): Instance | undefined => {
  const p = parts.find((q) => q.id === i.partId);
  return p ? { part: toStockPart(p), x: i.x, y: i.y, rotation: i.rotation } : undefined;
};

const center = (inst: Instance): { x: number; y: number } => {
  const b = instanceBBox(inst);
  return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
};

/** Contact distance between raw rectangles: tool borders kept at partGap. */
export const blockGap = (project: Pick<PrepProject, 'params'>): number => effectiveGap(project.params);

/** Instance of a rectangle part, with overlap blocking on. */
export const isBlocked = (project: PrepProject, partId: string): boolean => project.params.blockOverlap && project.parts.some((p) => p.id === partId && p.kind === 'rect');

const boxOf = (i: PrepInstance, parts: PrepPart[]): BBox | null => {
  const inst = asInstance(i, parts);
  return inst ? instanceBBox(inst) : null;
};

/** Rotated bboxes of the other blocked instances (free angle: conservative). */
function obstacles(project: PrepProject, exceptId?: string): BBox[] {
  return project.instances.flatMap((i) => (i.id !== exceptId && !i.parked && isBlocked(project, i.partId) ? [boxOf(i, project.parts)].filter((b): b is BBox => !!b) : []));
}

/** Move clamped at contact (sliding) for a blocked instance, unchanged otherwise. */
export function constrainMove(project: PrepProject, id: string, dx: number, dy: number): Vec2 {
  const i = project.instances.find((x) => x.id === id);
  const b = i && !i.parked && isBlocked(project, i.partId) ? boxOf(i, project.parts) : null;
  return b ? slideMove(b, { x: dx, y: dy }, obstacles(project, id), blockGap(project)) : { x: dx, y: dy };
}

/** Instance moved to the first free spot from where it is (blocked parts only). */
function placeFree(project: PrepProject, i: PrepInstance): PrepInstance {
  const b = isBlocked(project, i.partId) ? boxOf(i, project.parts) : null;
  if (!b) return i;
  const t = freeSpot(b, { x: b.minX, y: b.minY }, obstacles(project, i.id), blockGap(project));
  return { ...i, x: i.x + t.x, y: i.y + t.y };
}

/** True when rotating to `rotation` would make a blocked instance overlap another one. */
export function rotationBlocked(project: PrepProject, id: string, rotation: number): boolean {
  const i = project.instances.find((x) => x.id === id);
  if (!i || i.parked || !isBlocked(project, i.partId)) return false;
  const before = boxOf(i, project.parts);
  const after = boxOf(rotateTo(project, id, rotation).instances.find((x) => x.id === id)!, project.parts);
  const gap = blockGap(project);
  return !!before && !!after && obstacles(project, id).some((o) => !boxesClash(before, o, gap) && boxesClash(after, o, gap));
}

export const norm = (a: number): number => ((Math.round(a * 1000) / 1000) % 360 + 360) % 360;

/** Sets the absolute rotation, keeping the bbox centre where it is. */
export function rotateTo(project: PrepProject, id: string, rotation: number): PrepProject {
  return {
    ...project,
    instances: project.instances.map((i) => {
      if (i.id !== id) return i;
      const before = asInstance(i, project.parts);
      if (!before) return i;
      const c0 = center(before);
      const moved = { ...before, rotation: norm(rotation) };
      const c1 = center(moved);
      return { ...i, rotation: moved.rotation, x: i.x + c0.x - c1.x, y: i.y + c0.y - c1.y };
    }),
  };
}

export const rotateBy = (project: PrepProject, id: string, delta: number): PrepProject => {
  const cur = project.instances.find((i) => i.id === id);
  return cur ? rotateTo(project, id, cur.rotation + delta) : project;
};

/** Moves an instance; a blocked one stops at contact, a parked one moves freely and is placed again when it ends inside the stock. */
export function moveInstance(project: PrepProject, id: string, dx: number, dy: number): PrepProject {
  const cur = project.instances.find((i) => i.id === id);
  if (cur?.parked) {
    const moved = { ...cur, x: cur.x + dx, y: cur.y + dy };
    const b = boxOf(moved, project.parts);
    const inside = !!b && !!project.stockRect && rectContains(project.stockRect, rectOfBBox(b), 1e-6);
    const { parked: _p, ...placed } = moved;
    const next = inside ? placeFree(project, placed) : moved;
    return { ...project, instances: project.instances.map((i) => (i.id === id ? next : i)) };
  }
  const d = constrainMove(project, id, dx, dy);
  return { ...project, instances: project.instances.map((i) => (i.id === id ? { ...i, x: i.x + d.x, y: i.y + d.y } : i)) };
}

/** New instance at the origin, or the first free spot for a blocked part. */
export function addInstance(project: PrepProject, partId: string): { project: PrepProject; id: string } {
  const id = newId();
  const i = placeFree(project, { id, partId, x: 0, y: 0, rotation: 0 });
  return { id, project: { ...project, instances: [...project.instances, i] } };
}

export const removeInstance = (project: PrepProject, id: string): PrepProject => ({ ...project, instances: project.instances.filter((i) => i.id !== id) });

export interface ClipItem {
  partId: string;
  rotation: number;
}

export const copyOf = (project: PrepProject, id: string): ClipItem | null => {
  const i = project.instances.find((x) => x.id === id);
  return i ? { partId: i.partId, rotation: i.rotation } : null;
};

/** Pastes next to `near` (or the origin), offset so it does not hide the original; blocked parts go to a free spot. */
export function paste(project: PrepProject, clip: ClipItem, near?: { x: number; y: number }): { project: PrepProject; id: string } | null {
  if (!project.parts.some((p) => p.id === clip.partId)) return null;
  const id = newId();
  const o = 15;
  const i = placeFree(project, { id, partId: clip.partId, x: (near?.x ?? 0) + o, y: (near?.y ?? 0) + o, rotation: clip.rotation });
  return { id, project: { ...project, instances: [...project.instances, i] } };
}

/** Placed (not parked) instance count per part. */
export function countByPart(project: PrepProject, parked = false): Map<string, number> {
  const m = new Map<string, number>();
  for (const i of project.instances) if (!!i.parked === parked) m.set(i.partId, (m.get(i.partId) ?? 0) + 1);
  return m;
}

/** Parks an instance (to the right of the stock and of the other parked ones) or puts it back in the stock centre. */
export function setParked(project: PrepProject, id: string, parked: boolean): PrepProject {
  const cur = project.instances.find((i) => i.id === id);
  const s = project.stockRect;
  const b = cur ? boxOf(cur, project.parts) : null;
  if (!cur || !!cur.parked === parked) return project;
  const put = (x: number, y: number, flag: boolean): PrepProject => {
    const { parked: _p, ...rest } = cur;
    const moved = { ...rest, ...(flag ? { parked: true } : {}), x: cur.x + x, y: cur.y + y };
    const next = flag ? moved : placeFree(project, moved);
    return { ...project, instances: project.instances.map((i) => (i.id === id ? next : i)) };
  };
  if (!s || !b) return put(0, 0, parked);
  if (!parked) return put(s.x + s.w / 2 - (b.minX + b.maxX) / 2, s.y + s.h / 2 - (b.minY + b.maxY) / 2, false);
  const edge = project.instances.reduce((m, i) => {
    const o = i.parked && i.id !== id ? boxOf(i, project.parts) : null;
    return o ? Math.max(m, o.maxX) : m;
  }, s.x + s.w);
  const gap = project.params.partGap + project.params.toolDiameter;
  return put(edge + gap - b.minX, s.y - b.minY, true);
}
