// Screw candidate test: outside material, head + margin clear of every contour.
import { type Contour, type Vec2, distToSegment, pointInContour } from '../geometry';

/** Contours not nested in any other one (outer boundaries). */
export function outerContours(contours: Contour[]): Contour[] {
  return contours.filter((c, i) => !contours.some((o, j) => j !== i && c.length > 0 && pointInContour(c[0]!, o)));
}

/** Answers "can a screw go here" for a fixed set of contours; segments bucketed by clearance. */
export class ScrewChecker {
  private readonly ax: Float64Array;
  private readonly ay: Float64Array;
  private readonly bx: Float64Array;
  private readonly by: Float64Array;
  private readonly cells = new Map<number, number[]>();
  private readonly rows = new Map<number, Float64Array>();
  private readonly size: number;
  private readonly material: Contour[];

  /** clearance: min distance centre → contour (head radius + margin); `allowInHoles` false = whole outer area forbidden. */
  constructor(
    contours: Contour[],
    readonly clearance: number,
    allowInHoles = true,
  ) {
    this.material = allowInHoles ? contours : outerContours(contours);
    const segs: [Vec2, Vec2][] = [];
    for (const c of contours) for (let i = 0; i < c.length; i++) segs.push([c[i]!, c[(i + 1) % c.length]!]);
    const n = segs.length;
    this.ax = new Float64Array(n);
    this.ay = new Float64Array(n);
    this.bx = new Float64Array(n);
    this.by = new Float64Array(n);
    this.size = Math.max(clearance, 1);
    segs.forEach(([a, b], k) => {
      this.ax[k] = a.x;
      this.ay[k] = a.y;
      this.bx[k] = b.x;
      this.by[k] = b.y;
      const x0 = Math.floor(Math.min(a.x, b.x) / this.size);
      const x1 = Math.floor(Math.max(a.x, b.x) / this.size);
      const y0 = Math.floor(Math.min(a.y, b.y) / this.size);
      const y1 = Math.floor(Math.max(a.y, b.y) / this.size);
      for (let cx = x0; cx <= x1; cx++)
        for (let cy = y0; cy <= y1; cy++) {
          const key = this.key(cx, cy);
          const l = this.cells.get(key);
          if (l) l.push(k);
          else this.cells.set(key, [k]);
        }
    });
  }

  private key(cx: number, cy: number): number {
    return cx * 1_000_003 + cy;
  }

  /** Sorted x of material boundary crossings on the horizontal line y. */
  private crossings(y: number): Float64Array {
    let r = this.rows.get(y);
    if (r) return r;
    const xs: number[] = [];
    for (const c of this.material)
      for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
        const a = c[i]!;
        const b = c[j]!;
        if (a.y > y !== b.y > y) xs.push(((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x);
      }
    r = Float64Array.from(xs).sort();
    if (this.rows.size > 20000) this.rows.clear();
    this.rows.set(y, r);
    return r;
  }

  inMaterial(p: Vec2): boolean {
    const xs = this.crossings(p.y);
    let n = 0;
    while (n < xs.length && xs[n]! < p.x) n++;
    return n % 2 === 1;
  }

  /** Distance to the nearest contour, capped at the clearance. */
  nearest(p: Vec2): number {
    const cx = Math.floor(p.x / this.size);
    const cy = Math.floor(p.y / this.size);
    let best = Infinity;
    for (let i = cx - 1; i <= cx + 1; i++)
      for (let j = cy - 1; j <= cy + 1; j++) {
        const l = this.cells.get(this.key(i, j));
        if (!l) continue;
        for (const k of l) {
          const d = distToSegment(p, { x: this.ax[k]!, y: this.ay[k]! }, { x: this.bx[k]!, y: this.by[k]! });
          if (d < best) best = d;
        }
      }
    return Math.min(best, this.size);
  }

  /** Why a screw may not go at p, or null when it can. */
  problem(p: Vec2): 'insidePart' | 'tooClose' | null {
    if (this.inMaterial(p)) return 'insidePart';
    if (this.nearest(p) < this.clearance - 1e-9) return 'tooClose';
    return null;
  }

  ok(p: Vec2): boolean {
    return this.problem(p) === null;
  }
}
