// Planar geometry: points, rectangles, polygons; mm, X+ right, Y+ back.
import type { Vec2 } from '@toolbox/cnc-core';

export type { Vec2 };
/** Closed polyline, last point not repeated. */
export type Contour = Vec2[];

/** Axis-aligned rectangle: (x, y) is the min corner. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export const EMPTY_BBOX: BBox = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };

export function bboxOf(points: Iterable<Vec2>, into: BBox = { ...EMPTY_BBOX }): BBox {
  for (const p of points) {
    if (p.x < into.minX) into.minX = p.x;
    if (p.y < into.minY) into.minY = p.y;
    if (p.x > into.maxX) into.maxX = p.x;
    if (p.y > into.maxY) into.maxY = p.y;
  }
  return into;
}

export function bboxOfContours(contours: Contour[]): BBox {
  const b = { ...EMPTY_BBOX };
  for (const c of contours) bboxOf(c, b);
  return b;
}

export const bboxEmpty = (b: BBox): boolean => !(b.maxX >= b.minX && b.maxY >= b.minY);

export const rectOfBBox = (b: BBox): Rect => ({ x: b.minX, y: b.minY, w: b.maxX - b.minX, h: b.maxY - b.minY });

export const expandRect = (r: Rect, m: number): Rect => ({ x: r.x - m, y: r.y - m, w: r.w + 2 * m, h: r.h + 2 * m });

/** Rect `inner` lies inside `outer` (eps tolerance). */
export function rectContains(outer: Rect, inner: Rect, eps = 1e-9): boolean {
  return inner.x >= outer.x - eps && inner.y >= outer.y - eps && inner.x + inner.w <= outer.x + outer.w + eps && inner.y + inner.h <= outer.y + outer.h + eps;
}

/** Rotation in degrees, counter-clockwise, about the origin, then translation. */
export function transform(p: Vec2, rotationDeg: number, t: Vec2): Vec2 {
  const a = (rotationDeg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: c * p.x - s * p.y + t.x, y: s * p.x + c * p.y + t.y };
}

export const translate = (c: Contour, t: Vec2): Contour => c.map((p) => ({ x: p.x + t.x, y: p.y + t.y }));

/** Shoelace area, positive when counter-clockwise. */
export function signedArea(c: Contour): number {
  let a = 0;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) a += (c[j]!.x - c[i]!.x) * (c[j]!.y + c[i]!.y);
  return a / 2;
}

export const ccw = (c: Contour): Contour => (signedArea(c) < 0 ? [...c].reverse() : c);
export const cw = (c: Contour): Contour => (signedArea(c) > 0 ? [...c].reverse() : c);

/** Even-odd crossing test against one contour. */
export function pointInContour(p: Vec2, c: Contour): boolean {
  let inside = false;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    const a = c[i]!;
    const b = c[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Even-odd over every contour: inside material, holes excluded. */
export function pointInMaterial(p: Vec2, contours: Contour[]): boolean {
  let inside = false;
  for (const c of contours) if (pointInContour(p, c)) inside = !inside;
  return inside;
}

export function distToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Points of a circle, counter-clockwise, `n` segments. */
export function circle(c: Vec2, r: number, n: number, start = 0): Contour {
  return Array.from({ length: n }, (_, k) => {
    const a = start + (2 * Math.PI * k) / n;
    return { x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) };
  });
}

/** Segments for an arc of radius r spanning `sweep` rad within chord tolerance `tol`. */
export function arcSegments(r: number, sweep: number, tol: number): number {
  const s = Math.abs(sweep);
  if (!(r > 0) || s === 0) return 1;
  const step = r <= tol ? Math.PI / 2 : 2 * Math.acos(1 - tol / r);
  return Math.max(Math.ceil(s / step), Math.ceil((s / (2 * Math.PI)) * 8), 1);
}

/** Drops consecutive duplicates and the closing repeat. */
export function cleanContour(c: Contour, eps = 1e-9): Contour {
  const out: Contour = [];
  for (const p of c) {
    const q = out[out.length - 1];
    if (!q || Math.abs(q.x - p.x) > eps || Math.abs(q.y - p.y) > eps) out.push(p);
  }
  while (out.length > 1 && Math.abs(out[0]!.x - out[out.length - 1]!.x) <= eps && Math.abs(out[0]!.y - out[out.length - 1]!.y) <= eps) out.pop();
  return out;
}

export function distToContour(p: Vec2, c: Contour): number {
  let d = Infinity;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) d = Math.min(d, distToSegment(p, c[j]!, c[i]!));
  return d;
}

/** Smallest distance between the edges of two contours (0 when they cross). */
export function contourDistance(a: Contour, b: Contour): number {
  let d = Infinity;
  for (const p of a) d = Math.min(d, distToContour(p, b));
  for (const p of b) d = Math.min(d, distToContour(p, a));
  return d;
}

/** Contours nested in an odd number of others (even-odd holes of a contour set). */
export function holeContours(contours: Contour[]): Contour[] {
  return contours.filter((c, i) => c.length > 0 && contours.filter((o, j) => j !== i && pointInContour(c[0]!, o)).length % 2 === 1);
}

/** Outward offset by d (> 0) with round convex corners, so every point stays within d of the contour; CCW result. */
export function offsetContour(contour: Contour, d: number, tol = 0.05): Contour {
  const c = ccw(cleanContour(contour));
  if (!(d > 0) || c.length < 3) return c;
  const n = c.length;
  const out: Contour = [];
  for (let i = 0; i < n; i++) {
    const a = c[(i + n - 1) % n]!;
    const p = c[i]!;
    const b = c[(i + 1) % n]!;
    const e0 = { x: p.x - a.x, y: p.y - a.y };
    const e1 = { x: b.x - p.x, y: b.y - p.y };
    const l0 = Math.hypot(e0.x, e0.y) || 1;
    const l1 = Math.hypot(e1.x, e1.y) || 1;
    // Outward normal of a CCW edge is its direction turned clockwise.
    const n0 = { x: e0.y / l0, y: -e0.x / l0 };
    const n1 = { x: e1.y / l1, y: -e1.x / l1 };
    const turn = Math.atan2(e0.x * e1.y - e0.y * e1.x, e0.x * e1.x + e0.y * e1.y);
    if (turn > 1e-9) {
      const a0 = Math.atan2(n0.y, n0.x);
      const k = Math.max(1, arcSegments(d, turn, tol));
      for (let s = 0; s <= k; s++) {
        const t = a0 + (turn * s) / k;
        out.push({ x: p.x + d * Math.cos(t), y: p.y + d * Math.sin(t) });
      }
    } else {
      const m = { x: n0.x + n1.x, y: n0.y + n1.y };
      const dot = Math.max(0.2, m.x * n0.x + m.y * n0.y);
      out.push({ x: p.x + (m.x * d) / dot, y: p.y + (m.y * d) / dot });
    }
  }
  return cleanContour(out, 1e-6);
}
