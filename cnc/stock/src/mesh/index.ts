// Extrusion of a 2D profile with screw holes / counterbores into a closed triangle mesh; binary STL and 3MF.
import earcut from 'earcut';
import { strToU8, zipSync } from 'fflate';
import { type Contour, type Vec2, ccw, circle, cw } from '../geometry';

/** Through hole of diameter d, optionally counterbored from the top face. */
export interface ProfileHole {
  x: number;
  y: number;
  d: number;
  counterbore?: { d: number; depth: number };
}

export interface Profile {
  outline: Contour;
  holes: ProfileHole[];
  /** Through cut-outs of any shape; must not overlap each other, the holes or the outline. */
  cutouts?: Contour[];
}

/** Indexed triangles, mm; counter-clockwise seen from outside. */
export interface Mesh {
  positions: number[];
  indices: number[];
}

export interface ExtrudeOptions {
  /** Segments per hole circle. */
  segments?: number;
}

/** Closed mesh of the profile extruded from z = 0 to `thickness`. */
export function extrude(profile: Profile, thickness: number, opts: ExtrudeOptions = {}): Mesh {
  const n = opts.segments ?? 48;
  const positions: number[] = [];
  const indices: number[] = [];
  const ring = (pts: Contour, z: number): number[] =>
    pts.map((p) => {
      positions.push(p.x, p.y, z);
      return positions.length / 3 - 1;
    });
  const xy = (k: number): Vec2 => ({ x: positions[3 * k]!, y: positions[3 * k + 1]! });
  /** Horizontal triangle, flipped if needed so its normal points up or down. */
  const flat = (a: number, b: number, c: number, up: boolean): void => {
    const A = xy(a);
    const B = xy(b);
    const C = xy(c);
    const s = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x);
    if (s > 0 === up) indices.push(a, b, c);
    else indices.push(a, c, b);
  };
  /** Side wall between two copies of a ring; outward = right of the ring direction. */
  const wall = (lo: number[], hi: number[]): void => {
    for (let k = 0; k < lo.length; k++) {
      const k1 = (k + 1) % lo.length;
      indices.push(lo[k]!, lo[k1]!, hi[k1]!, lo[k]!, hi[k1]!, hi[k]!);
    }
  };
  /** Face from an outer ring + hole rings (vertex indices), triangulated with earcut. */
  const face = (rings: number[][], up: boolean): void => {
    const flatXY: number[] = [];
    const holeIdx: number[] = [];
    const map: number[] = [];
    rings.forEach((r, k) => {
      if (k > 0) holeIdx.push(map.length);
      for (const v of r) {
        const p = xy(v);
        flatXY.push(p.x, p.y);
        map.push(v);
      }
    });
    const tri = earcut(flatXY, holeIdx.length ? holeIdx : null);
    for (let k = 0; k < tri.length; k += 3) flat(map[tri[k]!]!, map[tri[k + 1]!]!, map[tri[k + 2]!]!, up);
  };

  const outline = ccw(profile.outline);
  const outLo = ring(outline, 0);
  const outHi = ring(outline, thickness);
  wall(outLo, outHi);
  const bottomHoles: number[][] = [];
  const topHoles: number[][] = [];
  for (const h of profile.holes) {
    const c = { x: h.x, y: h.y };
    const loc = cw(circle(c, h.d / 2, n));
    const cb = h.counterbore && h.counterbore.depth > 0 && h.counterbore.depth < thickness && h.counterbore.d > h.d ? h.counterbore : undefined;
    const locLo = ring(loc, 0);
    bottomHoles.push(locLo);
    if (!cb) {
      const locHi = ring(loc, thickness);
      wall(locLo, locHi);
      topHoles.push(locHi);
      continue;
    }
    const zf = thickness - cb.depth;
    const locMid = ring(loc, zf);
    wall(locLo, locMid);
    const cbr = cw(circle(c, cb.d / 2, n));
    const cbMid = ring(cbr, zf);
    const cbHi = ring(cbr, thickness);
    wall(cbMid, cbHi);
    // Counterbore floor: annulus between the two circles (same angles).
    for (let k = 0; k < n; k++) {
      const k1 = (k + 1) % n;
      flat(cbMid[k]!, cbMid[k1]!, locMid[k1]!, true);
      flat(cbMid[k]!, locMid[k1]!, locMid[k]!, true);
    }
    topHoles.push(cbHi);
  }
  for (const c of profile.cutouts ?? []) {
    const r = cw(c);
    const lo = ring(r, 0);
    const hi = ring(r, thickness);
    wall(lo, hi);
    bottomHoles.push(lo);
    topHoles.push(hi);
  }
  face([outLo, ...bottomHoles], false);
  face([outHi, ...topHoles], true);
  return { positions, indices };
}

/** Moves a mesh by (dx, dy, dz). */
export function translateMesh(m: Mesh, dx: number, dy: number, dz = 0): Mesh {
  const positions = m.positions.map((v, k) => v + (k % 3 === 0 ? dx : k % 3 === 1 ? dy : dz));
  return { positions, indices: [...m.indices] };
}

export function mergeMeshes(meshes: Mesh[]): Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const m of meshes) {
    const base = positions.length / 3;
    positions.push(...m.positions);
    for (const i of m.indices) indices.push(i + base);
  }
  return { positions, indices };
}

export const triangleCount = (m: Mesh): number => m.indices.length / 3;

/** Binary STL (little endian, mm). */
export function toStl(m: Mesh, header = 'cnc-stock'): Uint8Array {
  const count = triangleCount(m);
  const buf = new ArrayBuffer(84 + 50 * count);
  const dv = new DataView(buf);
  const head = strToU8(header.slice(0, 80));
  new Uint8Array(buf, 0, head.length).set(head);
  dv.setUint32(80, count, true);
  const p = (i: number): [number, number, number] => [m.positions[3 * i]!, m.positions[3 * i + 1]!, m.positions[3 * i + 2]!];
  for (let t = 0; t < count; t++) {
    const a = p(m.indices[3 * t]!);
    const b = p(m.indices[3 * t + 1]!);
    const c = p(m.indices[3 * t + 2]!);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let nx = u[1]! * v[2]! - u[2]! * v[1]!;
    let ny = u[2]! * v[0]! - u[0]! * v[2]!;
    let nz = u[0]! * v[1]! - u[1]! * v[0]!;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    const o = 84 + 50 * t;
    [nx, ny, nz, ...a, ...b, ...c].forEach((x, k) => dv.setFloat32(o + 4 * k, x, true));
    dv.setUint16(o + 48, 0, true);
  }
  return new Uint8Array(buf);
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (v: number): string => String(Math.round(v * 1e6) / 1e6);

/** 3MF package (zip), one object per mesh, units mm; meshes are written as given. */
export function to3mf(objects: { name: string; mesh: Mesh }[]): Uint8Array {
  const parts = objects.map((o, k) => {
    const v: string[] = [];
    for (let i = 0; i < o.mesh.positions.length; i += 3) v.push(`<vertex x="${num(o.mesh.positions[i]!)}" y="${num(o.mesh.positions[i + 1]!)}" z="${num(o.mesh.positions[i + 2]!)}"/>`);
    const t: string[] = [];
    for (let i = 0; i < o.mesh.indices.length; i += 3) t.push(`<triangle v1="${o.mesh.indices[i]}" v2="${o.mesh.indices[i + 1]}" v3="${o.mesh.indices[i + 2]}"/>`);
    return `<object id="${k + 1}" name="${esc(o.name)}" type="model"><mesh><vertices>${v.join('')}</vertices><triangles>${t.join('')}</triangles></mesh></object>`;
  });
  const items = objects.map((_, k) => `<item objectid="${k + 1}"/>`).join('');
  const model = `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources>${parts.join('')}</resources><build>${items}</build></model>`;
  const types = `<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`;
  return zipSync({ '[Content_Types].xml': strToU8(types), '_rels/.rels': strToU8(rels), '3D/3dmodel.model': strToU8(model) });
}
