// Flat plate from a triangle mesh (e.g. a STEP tessellation): top-view outline and through holes along the thinnest axis.
import { type Contour, type Vec2, bboxOf, ccw, cleanContour, cw, pointInContour, signedArea } from '../geometry';

export interface TriMesh {
  positions: ArrayLike<number>;
  indices: ArrayLike<number>;
}

export type PlateAxis = 'x' | 'y' | 'z';

export interface Plate {
  /** Counter-clockwise, mm, in the plane seen from +axis. */
  outline: Contour;
  /** Through holes, clockwise. */
  holes: Contour[];
  /** Outline then holes, as a part's contours. */
  contours: Contour[];
  thickness: number;
  /** Axis the plate is thin along (projection direction). */
  axis: PlateAxis;
}

interface Flat {
  uv: Float64Array;
  w: Float64Array;
  tris: Uint32Array;
}

/** (u, v, w) right-handed with w the thin axis. */
const FRAMES: Record<PlateAxis, [number, number, number]> = { x: [1, 2, 0], y: [2, 0, 1], z: [0, 1, 2] };

function flatten(meshes: TriMesh[], axis: PlateAxis): Flat {
  const [iu, iv, iw] = FRAMES[axis];
  const count = meshes.reduce((n, m) => n + m.positions.length / 3, 0);
  const uv = new Float64Array(2 * count);
  const w = new Float64Array(count);
  const tris: number[] = [];
  let base = 0;
  for (const m of meshes) {
    const n = m.positions.length / 3;
    for (let k = 0; k < n; k++) {
      uv[2 * (base + k)] = m.positions[3 * k + iu]!;
      uv[2 * (base + k) + 1] = m.positions[3 * k + iv]!;
      w[base + k] = m.positions[3 * k + iw]!;
    }
    for (let k = 0; k < m.indices.length; k++) tris.push(m.indices[k]! + base);
    base += n;
  }
  return { uv, w, tris: Uint32Array.from(tris) };
}

const area2 = (f: Flat, a: number, b: number, c: number): number =>
  (f.uv[2 * b]! - f.uv[2 * a]!) * (f.uv[2 * c + 1]! - f.uv[2 * a + 1]!) - (f.uv[2 * b + 1]! - f.uv[2 * a + 1]!) * (f.uv[2 * c]! - f.uv[2 * a]!);

/** Boundary loops of the horizontal triangles at height `at`, welded on a 1 µm grid. */
function faceLoops(f: Flat, at: number, tol: number): Contour[] {
  const q = 1e-3;
  const key = (i: number): string => `${Math.round(f.uv[2 * i]! / q)},${Math.round(f.uv[2 * i + 1]! / q)}`;
  const pos = new Map<string, Vec2>();
  const edges = new Map<string, number>();
  const add = (a: string, b: string) => edges.set(`${a}|${b}`, (edges.get(`${a}|${b}`) ?? 0) + 1);
  for (let t = 0; t < f.tris.length; t += 3) {
    let a = f.tris[t]!;
    let b = f.tris[t + 1]!;
    const c = f.tris[t + 2]!;
    if (Math.abs(f.w[a]! - at) > tol || Math.abs(f.w[b]! - at) > tol || Math.abs(f.w[c]! - at) > tol) continue;
    const s = area2(f, a, b, c);
    if (Math.abs(s) < 1e-12) continue;
    if (s < 0) [a, b] = [b, a];
    const ks = [key(a), key(b), key(c)];
    [a, b, c].forEach((v, k) => pos.set(ks[k]!, { x: f.uv[2 * v]!, y: f.uv[2 * v + 1]! }));
    if (ks[0] === ks[1] || ks[1] === ks[2] || ks[0] === ks[2]) continue;
    add(ks[0]!, ks[1]!);
    add(ks[1]!, ks[2]!);
    add(ks[2]!, ks[0]!);
  }
  const next = new Map<string, string[]>();
  for (const [e, n] of edges) {
    const [a, b] = e.split('|') as [string, string];
    const back = edges.get(`${b}|${a}`) ?? 0;
    for (let k = 0; k < n - back; k++) next.set(a, [...(next.get(a) ?? []), b]);
  }
  const loops: Contour[] = [];
  for (const start of [...next.keys()]) {
    while (next.get(start)?.length) {
      const loop: Contour = [];
      let cur = start;
      for (let guard = 0; guard <= edges.size; guard++) {
        loop.push(pos.get(cur)!);
        const outs = next.get(cur);
        const nxt = outs?.pop();
        if (nxt === undefined) break;
        cur = nxt;
        if (cur === start) break;
      }
      const c = cleanContour(loop, 1e-9);
      if (c.length >= 3) loops.push(c);
    }
  }
  return loops;
}

/** Points just inside a hole loop (clockwise), next to its edges: a counterbore or pocket floor covers them. */
function rimPoints(c: Contour, eps = 0.005): Vec2[] {
  const step = Math.max(1, Math.floor(c.length / 24));
  const out: Vec2[] = [];
  for (let i = 0; i < c.length; i += step) {
    const a = c[i]!;
    const b = c[(i + 1) % c.length]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l < 1e-9) continue;
    out.push({ x: (a.x + b.x) / 2 + ((b.y - a.y) / l) * eps, y: (a.y + b.y) / 2 - ((b.x - a.x) / l) * eps });
  }
  return out;
}

/** Some non-vertical triangle covers p seen along the axis. */
function covered(f: Flat, p: Vec2): boolean {
  for (let t = 0; t < f.tris.length; t += 3) {
    const a = f.tris[t]!;
    const b = f.tris[t + 1]!;
    const c = f.tris[t + 2]!;
    const s = area2(f, a, b, c);
    if (Math.abs(s) < 1e-9) continue;
    const side = (i: number, j: number): number => (f.uv[2 * j]! - f.uv[2 * i]!) * (p.y - f.uv[2 * i + 1]!) - (f.uv[2 * j + 1]! - f.uv[2 * i + 1]!) * (p.x - f.uv[2 * i]!);
    const d0 = side(a, b) * Math.sign(s);
    const d1 = side(b, c) * Math.sign(s);
    const d2 = side(c, a) * Math.sign(s);
    if (d0 > 0 && d1 > 0 && d2 > 0) return true;
  }
  return false;
}

function centroid(c: Contour): Vec2 {
  const b = bboxOf(c);
  return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
}

/** Plate outline and through holes; null when the mesh has no horizontal face along its thinnest axis. */
export function plateFromMesh(input: TriMesh | TriMesh[]): Plate | null {
  const meshes = Array.isArray(input) ? input : [input];
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const m of meshes)
    for (let k = 0; k < m.positions.length; k++) {
      const v = m.positions[k]!;
      lo[k % 3] = Math.min(lo[k % 3]!, v);
      hi[k % 3] = Math.max(hi[k % 3]!, v);
    }
  const ext = [0, 1, 2].map((k) => hi[k]! - lo[k]!);
  if (!ext.every((e) => Number.isFinite(e))) return null;
  const k = ext.indexOf(Math.min(...ext));
  const axis = (['x', 'y', 'z'] as const)[k]!;
  const thickness = ext[k]!;
  const f = flatten(meshes, axis);
  const tol = Math.max(1e-3, thickness * 1e-3);
  const loops = [...faceLoops(f, hi[k]!, tol), ...faceLoops(f, lo[k]!, tol)];
  if (!loops.length) return null;
  const outer = loops.reduce((best, c) => (signedArea(c) > signedArea(best) ? c : best));
  if (!(signedArea(outer) > 0)) return null;
  const holes: Contour[] = [];
  for (const c of loops) {
    const a = signedArea(c);
    if (a >= 0 || !pointInContour(c[0]!, outer) || rimPoints(c).some((p) => covered(f, p))) continue;
    const m = centroid(c);
    const dup = holes.some((h) => Math.abs(Math.abs(signedArea(h)) + a) <= 0.01 * -a && Math.hypot(centroid(h).x - m.x, centroid(h).y - m.y) <= 0.05);
    if (!dup) holes.push(cw(c));
  }
  const outline = ccw(outer);
  return { outline, holes, contours: [outline, ...holes], thickness, axis };
}
