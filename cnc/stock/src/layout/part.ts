// Parts (contour sets) and their placed instances.
import { type BBox, type Contour, bboxOf, bboxOfContours, transform, translate } from '../geometry';

/** Part in its own frame; contours closed, even-odd nesting (outer, holes, islands…). */
export interface Part {
  id: string;
  name: string;
  contours: Contour[];
}

/** Part rotated by `rotation` degrees (CCW, about the part origin), then moved by (x, y). */
export interface Instance {
  part: Part;
  x: number;
  y: number;
  rotation: number;
}

/** L × l rectangle with its min corner at the origin. */
export function rectanglePart(length: number, width: number, name = `Rectangle ${length} x ${width}`, id = name): Part {
  return { id, name, contours: [[{ x: 0, y: 0 }, { x: length, y: 0 }, { x: length, y: width }, { x: 0, y: width }]] };
}

/** Part from contours (e.g. a parsed DXF), moved so its bbox min corner is the origin. */
export function partFromContours(contours: Contour[], name: string, id = name): Part {
  const b = bboxOfContours(contours);
  return { id, name, contours: contours.map((c) => translate(c, { x: -b.minX, y: -b.minY })) };
}

export function placedContours(inst: Instance): Contour[] {
  return inst.part.contours.map((c) => c.map((p) => transform(p, inst.rotation, inst)));
}

/** From the rotated points, never from a rotated bbox. */
export function instanceBBox(inst: Instance): BBox {
  const b = bboxOfContours([]);
  for (const c of inst.part.contours) bboxOf(c.map((p) => transform(p, inst.rotation, inst)), b);
  return b;
}

export function layoutBBox(instances: Instance[]): BBox {
  return bboxOfContours(instances.flatMap(placedContours));
}

export const layoutContours = (instances: Instance[]): Contour[] => instances.flatMap(placedContours);

export function translateInstances(instances: Instance[], t: { x: number; y: number }): Instance[] {
  return instances.map((i) => ({ ...i, x: i.x + t.x, y: i.y + t.y }));
}

