// Arranger contract shared by every strategy.
import { type BBox, bboxEmpty } from '../geometry';
import { type Instance, type Part, layoutBBox } from './part';

export interface ArrangeItem {
  part: Part;
  quantity: number;
}

export interface ArrangeConstraints {
  /** Min distance between parts (real contours for contour arrangers), mm. */
  partGap?: number;
  /** Rotation candidates, degrees; default depends on the arranger. */
  rotations?: number[];
  /** Raster cell of the contour arranger, mm. */
  resolution?: number;
  /** Target box (bbox of the result must fit); arrangers that cannot use it ignore it. */
  container?: { w: number; h: number };
  /** Cutter Ø: borders may overlap, only raw parts can't; raw gap = max(partGap, toolDiameter) so one pass separates them. */
  toolDiameter?: number;
}

/** Raw contour gap an arranger keeps: partGap between the tool borders. */
export const effectiveGap = (c: ArrangeConstraints): number => Math.max(c.partGap ?? 20, Math.max(0, c.toolDiameter ?? 0));

export interface Arrangement {
  arranger: string;
  instances: Instance[];
  bbox: BBox;
}

/** Produces candidate arrangements (min corner at the origin); the caller picks one (smallest stock). */
export interface Arranger {
  id: string;
  arrange(items: ArrangeItem[], c: ArrangeConstraints): Arrangement[];
}

export const bboxArea = (b: BBox): number => (bboxEmpty(b) ? 0 : (b.maxX - b.minX) * (b.maxY - b.minY));

/** Copies list from items, largest part first. */
export function expandItems(items: ArrangeItem[]): Part[] {
  return items.flatMap((it) => Array.from({ length: Math.max(0, Math.floor(it.quantity)) }, () => it.part));
}

/** Arrangement with its bbox min moved to the origin. */
export function normalized(arranger: string, instances: Instance[]): Arrangement {
  const b = layoutBBox(instances);
  const moved = instances.map((i) => ({ ...i, x: i.x - b.minX, y: i.y - b.minY }));
  return { arranger, instances: moved, bbox: { minX: 0, minY: 0, maxX: b.maxX - b.minX, maxY: b.maxY - b.minY } };
}
