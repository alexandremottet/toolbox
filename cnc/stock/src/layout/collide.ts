// Axis-aligned box collisions with a gap: blocking moves, sliding along obstacles, first free spot.
import type { BBox, Vec2 } from '../geometry';

const EPS = 1e-6;

/** Boxes closer than `gap` on both axes (Chebyshev, conservative vs the Euclidean corner gap). */
export function boxesClash(a: BBox, b: BBox, gap: number): boolean {
  return a.minX < b.maxX + gap - EPS && b.minX < a.maxX + gap - EPS && a.minY < b.maxY + gap - EPS && b.minY < a.maxY + gap - EPS;
}

export const moveBox = (b: BBox, d: Vec2): BBox => ({ minX: b.minX + d.x, minY: b.minY + d.y, maxX: b.maxX + d.x, maxY: b.maxY + d.y });

/** Longest move along one axis before touching an obstacle (swept, no tunnelling). */
function sweep(box: BBox, d: number, axis: 'x' | 'y', obstacles: BBox[], gap: number): number {
  const [lo, hi, olo, ohi] = axis === 'x' ? (['minX', 'maxX', 'minY', 'maxY'] as const) : (['minY', 'maxY', 'minX', 'maxX'] as const);
  let out = d;
  for (const o of obstacles) {
    if (!(box[olo] < o[ohi] + gap - EPS && o[olo] < box[ohi] + gap - EPS)) continue;
    if (out > 0 && box[hi] + gap <= o[lo] + EPS) out = Math.min(out, o[lo] - gap - box[hi]);
    else if (out < 0 && box[lo] >= o[hi] + gap - EPS) out = Math.max(out, o[hi] + gap - box[lo]);
  }
  return out;
}

/**
 * Move (dx, dy) clamped at contact, sliding along obstacles: X then Y and Y then X, the longer kept.
 * Obstacles the box already clashes with are ignored, so an overlapping part can be pulled out.
 */
export function slideMove(box: BBox, d: Vec2, obstacles: BBox[], gap: number): Vec2 {
  const obs = obstacles.filter((o) => !boxesClash(box, o, gap));
  const xFirst = sweep(box, d.x, 'x', obs, gap);
  const a = { x: xFirst, y: sweep(moveBox(box, { x: xFirst, y: 0 }), d.y, 'y', obs, gap) };
  const yFirst = sweep(box, d.y, 'y', obs, gap);
  const b = { x: sweep(moveBox(box, { x: 0, y: yFirst }), d.x, 'x', obs, gap), y: yFirst };
  const len = (v: Vec2) => v.x * v.x + v.y * v.y;
  return len(b) > len(a) + EPS ? b : a;
}

/** Translation putting the box at `target` (min corner) or, when it clashes, at the nearest free candidate spot. */
export function freeSpot(box: BBox, target: Vec2, obstacles: BBox[], gap: number): Vec2 {
  const w = box.maxX - box.minX;
  const h = box.maxY - box.minY;
  const at = (p: Vec2): BBox => ({ minX: p.x, minY: p.y, maxX: p.x + w, maxY: p.y + h });
  const free = (p: Vec2) => obstacles.every((o) => !boxesClash(at(p), o, gap));
  const cands: Vec2[] = [target];
  for (const o of obstacles) {
    const xs = [o.maxX + gap, o.minX - gap - w, target.x];
    const ys = [o.maxY + gap, o.minY - gap - h, target.y];
    for (const x of xs) for (const y of ys) cands.push({ x, y });
    cands.push({ x: o.minX, y: o.maxY + gap }, { x: o.maxX + gap, y: o.minY });
  }
  const dist = (p: Vec2) => (p.x - target.x) ** 2 + (p.y - target.y) ** 2;
  const best = cands.filter(free).sort((p, q) => dist(p) - dist(q))[0];
  // Fallback, always free: right of everything.
  const p = best ?? { x: Math.max(target.x, ...obstacles.map((o) => o.maxX + gap)), y: target.y };
  return { x: p.x - box.minX, y: p.y - box.minY };
}
