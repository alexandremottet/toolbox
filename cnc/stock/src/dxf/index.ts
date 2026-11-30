// Minimal DXF reader: ENTITIES → closed contours in mm (no blocks/INSERT).
import { type BBox, type Contour, type Vec2, arcSegments, bboxOfContours, cleanContour } from '../geometry';

export interface DxfOptions {
  /** Max chord deviation when tessellating curves, mm. */
  tolerance?: number;
  /** Endpoint gap closed when chaining open entities, mm. */
  joinTolerance?: number;
}

export interface DxfResult {
  /** Closed contours in mm, file coordinates. */
  contours: Contour[];
  /** Chains that could not be closed (ignored by layout). */
  open: Vec2[][];
  /** From tessellated points, so arcs and bulges are included. */
  bbox: BBox;
  /** $INSUNITS code (0 = unitless) and the factor applied to reach mm. */
  units: { code: number; scale: number; known: boolean };
  /** Entity types skipped, with counts. */
  ignored: Record<string, number>;
}

const UNIT_SCALE: Record<number, number> = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000, 8: 0.0000254, 9: 0.0254, 10: 914.4, 13: 0.001, 14: 100 };

type Pair = [number, string];
interface Entity {
  type: string;
  pairs: Pair[];
}

function pairs(text: string): Pair[] {
  const lines = text.split(/\r\n|\r|\n/);
  const out: Pair[] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = Number.parseInt(lines[i]!.trim(), 10);
    if (Number.isNaN(code)) continue;
    out.push([code, lines[i + 1]!.trim()]);
  }
  return out;
}

function sections(ps: Pair[]): { header: Pair[]; entities: Entity[] } {
  const header: Pair[] = [];
  const entities: Entity[] = [];
  let section = '';
  let cur: Entity | null = null;
  for (let i = 0; i < ps.length; i++) {
    const [code, value] = ps[i]!;
    if (code === 0 && value === 'SECTION') {
      section = ps[i + 1]?.[0] === 2 ? ps[i + 1]![1] : '';
      i++;
      continue;
    }
    if (code === 0 && value === 'ENDSEC') {
      section = '';
      cur = null;
      continue;
    }
    if (section === 'HEADER') header.push([code, value]);
    else if (section === 'ENTITIES') {
      if (code === 0) {
        cur = { type: value, pairs: [] };
        entities.push(cur);
      } else cur?.pairs.push([code, value]);
    }
  }
  return { header, entities };
}

function insunits(header: Pair[]): number {
  for (let i = 0; i < header.length; i++) {
    if (header[i]![0] === 9 && header[i]![1] === '$INSUNITS') {
      const v = header[i + 1];
      return v && v[0] === 70 ? Number.parseInt(v[1], 10) || 0 : 0;
    }
  }
  return 0;
}

const num = (e: Entity, code: number, dflt = 0): number => {
  const p = e.pairs.find((q) => q[0] === code);
  const v = p ? Number.parseFloat(p[1]) : NaN;
  return Number.isFinite(v) ? v : dflt;
};
const nums = (e: Entity, code: number): number[] => e.pairs.filter((q) => q[0] === code).map((q) => Number.parseFloat(q[1]));

/** OCS with extrusion Z < 0 mirrors X (arbitrary axis algorithm for (0,0,-1)). */
const mirrored = (e: Entity): boolean => num(e, 230, 1) < 0;
const ocs = (p: Vec2, m: boolean): Vec2 => (m ? { x: -p.x, y: p.y } : p);

function arcPoints(c: Vec2, r: number, a0: number, sweep: number, tol: number): Vec2[] {
  const n = arcSegments(r, sweep, tol);
  return Array.from({ length: n + 1 }, (_, k) => {
    const a = a0 + (sweep * k) / n;
    return { x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) };
  });
}

/** Points from p1 to p2 for a polyline bulge (tan(θ/4)), p1 excluded. */
function bulgePoints(p1: Vec2, p2: Vec2, bulge: number, tol: number): Vec2[] {
  if (Math.abs(bulge) < 1e-12) return [p2];
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const d = Math.hypot(dx, dy);
  if (d === 0) return [p2];
  const theta = 4 * Math.atan(bulge);
  const h = (d * (1 - bulge * bulge)) / (4 * bulge);
  const c = { x: (p1.x + p2.x) / 2 - (dy / d) * h, y: (p1.y + p2.y) / 2 + (dx / d) * h };
  const r = Math.hypot(p1.x - c.x, p1.y - c.y);
  const pts = arcPoints(c, r, Math.atan2(p1.y - c.y, p1.x - c.x), theta, tol).slice(1);
  pts[pts.length - 1] = p2;
  return pts;
}

function polyPoints(verts: { p: Vec2; bulge: number }[], closed: boolean, tol: number): Vec2[] {
  if (!verts.length) return [];
  const out: Vec2[] = [verts[0]!.p];
  const n = closed ? verts.length : verts.length - 1;
  for (let i = 0; i < n; i++) out.push(...bulgePoints(verts[i]!.p, verts[(i + 1) % verts.length]!.p, verts[i]!.bulge, tol));
  return out;
}

function lwVertices(e: Entity): { p: Vec2; bulge: number }[] {
  const verts: { p: Vec2; bulge: number }[] = [];
  for (const [code, v] of e.pairs) {
    const f = Number.parseFloat(v);
    if (code === 10) verts.push({ p: { x: f, y: 0 }, bulge: 0 });
    else if (code === 20 && verts.length) verts[verts.length - 1]!.p.y = f;
    else if (code === 42 && verts.length) verts[verts.length - 1]!.bulge = f;
  }
  return verts;
}

/** Point on a (rational) B-spline at u, de Boor. */
function deBoor(u: number, deg: number, knots: number[], ctrl: Vec2[], w: number[]): Vec2 {
  const n = ctrl.length;
  let k = deg;
  while (k < n - 1 && u >= knots[k + 1]!) k++;
  const d = Array.from({ length: deg + 1 }, (_, j) => {
    const p = ctrl[j + k - deg]!;
    const wt = w[j + k - deg] ?? 1;
    return { x: p.x * wt, y: p.y * wt, w: wt };
  });
  for (let r = 1; r <= deg; r++) {
    for (let j = deg; j >= r; j--) {
      const i = j + k - deg;
      const den = knots[i + deg - r + 1]! - knots[i]!;
      const a = den === 0 ? 0 : (u - knots[i]!) / den;
      const A = d[j - 1]!;
      const B = d[j]!;
      d[j] = { x: (1 - a) * A.x + a * B.x, y: (1 - a) * A.y + a * B.y, w: (1 - a) * A.w + a * B.w };
    }
  }
  const q = d[deg]!;
  return { x: q.x / q.w, y: q.y / q.w };
}

function splinePoints(e: Entity, tol: number): Vec2[] {
  const xs = nums(e, 10);
  const ys = nums(e, 20);
  const ctrl = xs.map((x, i) => ({ x, y: ys[i] ?? 0 }));
  const deg = num(e, 71, 3);
  const knots = nums(e, 40);
  const w = nums(e, 41);
  if (ctrl.length > deg && knots.length === ctrl.length + deg + 1) {
    const u0 = knots[deg]!;
    const u1 = knots[ctrl.length]!;
    let len = 0;
    for (let i = 1; i < ctrl.length; i++) len += Math.hypot(ctrl[i]!.x - ctrl[i - 1]!.x, ctrl[i]!.y - ctrl[i - 1]!.y);
    // Control polygon length bounds the curve; ~sqrt(tol) step keeps sag small.
    const n = Math.min(4000, Math.max(ctrl.length * 8, Math.ceil(len / Math.max(0.5, 4 * Math.sqrt(tol)))));
    return Array.from({ length: n + 1 }, (_, k) => deBoor(u0 + ((u1 - u0) * k) / n, deg, knots, ctrl, w));
  }
  const fx = nums(e, 11);
  const fy = nums(e, 21);
  if (fx.length >= 2) return fx.map((x, i) => ({ x, y: fy[i] ?? 0 }));
  return ctrl;
}

interface Piece {
  pts: Vec2[];
  closed: boolean;
}

function entityPieces(entities: Entity[], tol: number, ignored: Record<string, number>): Piece[] {
  const out: Piece[] = [];
  for (let i = 0; i < entities.length; i++) {
    const e = entities[i]!;
    const m = mirrored(e);
    switch (e.type) {
      case 'LINE':
        out.push({ pts: [{ x: num(e, 10), y: num(e, 20) }, { x: num(e, 11), y: num(e, 21) }], closed: false });
        break;
      case 'CIRCLE': {
        const c = ocs({ x: num(e, 10), y: num(e, 20) }, m);
        out.push({ pts: arcPoints(c, num(e, 40), 0, 2 * Math.PI, tol).slice(0, -1), closed: true });
        break;
      }
      case 'ARC': {
        const c = { x: num(e, 10), y: num(e, 20) };
        const a0 = (num(e, 50) * Math.PI) / 180;
        let a1 = (num(e, 51) * Math.PI) / 180;
        while (a1 <= a0) a1 += 2 * Math.PI;
        out.push({ pts: arcPoints(c, num(e, 40), a0, a1 - a0, tol).map((p) => ocs(p, m)), closed: false });
        break;
      }
      case 'LWPOLYLINE': {
        const closed = (num(e, 70) & 1) === 1;
        out.push({ pts: polyPoints(lwVertices(e), closed, tol).map((p) => ocs(p, m)), closed });
        break;
      }
      case 'POLYLINE': {
        const flags = num(e, 70);
        const verts: { p: Vec2; bulge: number }[] = [];
        let j = i + 1;
        for (; j < entities.length && entities[j]!.type === 'VERTEX'; j++) {
          const v = entities[j]!;
          verts.push({ p: { x: num(v, 10), y: num(v, 20) }, bulge: num(v, 42) });
        }
        if (entities[j]?.type === 'SEQEND') j++;
        i = j - 1;
        if (flags & (16 | 64)) {
          ignored['POLYLINE (mesh)'] = (ignored['POLYLINE (mesh)'] ?? 0) + 1;
          break;
        }
        const closed = (flags & 1) === 1;
        out.push({ pts: polyPoints(verts, closed, tol).map((p) => ocs(p, m)), closed });
        break;
      }
      case 'ELLIPSE': {
        const c = { x: num(e, 10), y: num(e, 20) };
        const mx = num(e, 11);
        const my = num(e, 21);
        const ratio = num(e, 40, 1);
        const t0 = num(e, 41, 0);
        let t1 = num(e, 42, 2 * Math.PI);
        while (t1 <= t0) t1 += 2 * Math.PI;
        const full = Math.abs(t1 - t0 - 2 * Math.PI) < 1e-9;
        const a = Math.hypot(mx, my);
        const n = arcSegments(a, t1 - t0, tol);
        const pts = Array.from({ length: n + 1 }, (_, k) => {
          const t = t0 + ((t1 - t0) * k) / n;
          const u = Math.cos(t);
          // WCS entity: extrusion −Z flips the minor axis (N × major).
          const v = Math.sin(t) * ratio * (m ? -1 : 1);
          return { x: c.x + u * mx - v * my, y: c.y + u * my + v * mx };
        });
        out.push({ pts: full ? pts.slice(0, -1) : pts, closed: full });
        break;
      }
      case 'SPLINE': {
        const pts = splinePoints(e, tol);
        out.push({ pts, closed: (num(e, 70) & 1) === 1 });
        break;
      }
      default:
        ignored[e.type] = (ignored[e.type] ?? 0) + 1;
    }
  }
  return out;
}

const near = (a: Vec2, b: Vec2, tol: number): boolean => Math.abs(a.x - b.x) <= tol && Math.abs(a.y - b.y) <= tol;

/** Joins open pieces end to end (either direction) into closed contours where possible. */
function chain(open: Vec2[][], tol: number): { closed: Vec2[][]; open: Vec2[][] } {
  const pool = open.filter((p) => p.length >= 2);
  const closed: Vec2[][] = [];
  const left: Vec2[][] = [];
  while (pool.length) {
    let cur = pool.pop()!;
    let grown = true;
    while (grown && !near(cur[0]!, cur[cur.length - 1]!, tol)) {
      grown = false;
      for (let k = 0; k < pool.length; k++) {
        const p = pool[k]!;
        const end = cur[cur.length - 1]!;
        const start = cur[0]!;
        let next: Vec2[] | null = null;
        if (near(end, p[0]!, tol)) next = [...cur, ...p.slice(1)];
        else if (near(end, p[p.length - 1]!, tol)) next = [...cur, ...[...p].reverse().slice(1)];
        else if (near(start, p[p.length - 1]!, tol)) next = [...p, ...cur.slice(1)];
        else if (near(start, p[0]!, tol)) next = [...[...p].reverse(), ...cur.slice(1)];
        if (next) {
          cur = next;
          pool.splice(k, 1);
          grown = true;
          break;
        }
      }
    }
    if (cur.length > 2 && near(cur[0]!, cur[cur.length - 1]!, tol)) closed.push(cur.slice(0, -1));
    else left.push(cur);
  }
  return { closed, open: left };
}

export function parseDxf(text: string, opts: DxfOptions = {}): DxfResult {
  const { header, entities } = sections(pairs(text));
  const code = insunits(header);
  const known = code in UNIT_SCALE;
  const scale = known ? UNIT_SCALE[code]! : 1;
  const tol = (opts.tolerance ?? 0.05) / scale;
  const joinTol = (opts.joinTolerance ?? 0.01) / scale;
  const ignored: Record<string, number> = {};
  const pieces = entityPieces(entities, tol, ignored);
  const closedRaw = pieces.filter((p) => p.closed).map((p) => p.pts);
  const joined = chain(
    pieces.filter((p) => !p.closed).map((p) => p.pts),
    joinTol,
  );
  const toMm = (c: Vec2[]): Vec2[] => c.map((p) => ({ x: p.x * scale, y: p.y * scale }));
  const contours = [...closedRaw, ...joined.closed].map((c) => cleanContour(toMm(c))).filter((c) => c.length >= 3);
  return { contours, open: joined.open.map(toMm), bbox: bboxOfContours(contours), units: { code, scale, known }, ignored };
}

export * from './write';
