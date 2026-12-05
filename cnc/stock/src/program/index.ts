// Pointing program: cnc-core template that drills the screw holes through the stock, then pauses for screwing.
import { type GraphEdge, type GraphNode, type Template, type TemplateParam, type Vec2, createNode } from '@toolbox/cnc-core';

/** Max drill exit below the stock: no spoilboard, the drill comes out over a tapped M6 hole. */
export const MAX_OVERSHOOT = 1;

export interface PointingOptions {
  name?: string;
  /** Stock thickness, mm: bounds the depth. */
  thickness: number;
  /** Depth from the stock top (default of the `depth` template param), clamped to [0.1, thickness + MAX_OVERSHOOT]. */
  depth?: number;
  /** Reference hole indices as machine settings count them (template params holeX / holeY defaults). */
  referenceHole?: { i: number; j: number };
  probeZ?: boolean;
  /** 'grid': the program sets G54 on hole (holeX, holeY); 'current': it keeps the work origin set by hand on the reference hole. */
  origin?: 'grid' | 'current';
  drillDiameter?: number;
  rpm?: number;
  spinUp?: number;
  feed?: number;
  /** Peck step, mm (0 = single plunge). */
  peck?: number;
  retract?: number;
  safeZ?: number;
  pauseMessage?: string;
  /** Where the bit goes after the last hole, before the pause (work coords, safe Z); null axis = unchanged. */
  endAt?: { x: number | null; y: number | null };
}

const id = (): string => crypto.randomUUID();

/** Nearest-neighbour order from the first point, to shorten rapids. */
export function orderPoints(points: Vec2[]): Vec2[] {
  const left = [...points].sort((a, b) => a.y - b.y || a.x - b.x);
  const out: Vec2[] = [];
  let cur = left.shift();
  while (cur) {
    out.push(cur);
    let k = -1;
    let best = Infinity;
    for (let i = 0; i < left.length; i++) {
      const d = Math.hypot(left[i]!.x - cur.x, left[i]!.y - cur.y);
      if (d < best - 1e-9) {
        best = d;
        k = i;
      }
    }
    cur = k >= 0 ? left.splice(k, 1)[0] : undefined;
  }
  return out;
}

export const DEFAULT_POINTING_DEPTH = 2;

export const clampDepth = (v: number | undefined, thickness: number): number =>
  Math.min(thickness + MAX_OVERSHOOT, Math.max(0.1, v ?? DEFAULT_POINTING_DEPTH));

/** start → [probeZ] → [gridOrigin(holeX, holeY, 0)] → M3 → points (mm from ref hole) → drill `depth` from the stock top → M5 → [move to endAt] → M0. */
export function pointingTemplate(screws: Vec2[], opts: PointingOptions): Template {
  const depth = clampDepth(opts.depth, opts.thickness);
  const ref = opts.referenceHole ?? { i: 1, j: 1 };
  const dia = opts.drillDiameter ?? 6.5;
  const grid = (opts.origin ?? 'grid') === 'grid';
  const params: TemplateParam[] = [
    ...(grid
      ? [
          { key: 'holeX', label: 'Trou de référence X', default: ref.i },
          { key: 'holeY', label: 'Trou de référence Y', default: ref.j },
        ]
      : []),
    { key: 'depth', label: 'Profondeur depuis le haut du brut (mm)', default: depth, min: 0.1 },
  ];
  const at = (k: number): Vec2 => ({ x: k * 260, y: 0 });
  let k = 0;
  const nodes: GraphNode[] = [createNode('start', at(k++), { safeZ: opts.safeZ ?? 5, comment: opts.name ?? 'Pointage vis brut' })];
  if (opts.probeZ) nodes.push(createNode('probeZ', at(k++)));
  if (grid) nodes.push(createNode('gridOrigin', at(k++), { holeX: 'holeX', holeY: 'holeY', fixture: 0 }));
  nodes.push(
    createNode('spindle', at(k++), { on: true, rpm: opts.rpm ?? 12000, spinUp: opts.spinUp ?? 3 }),
    createNode('points', at(k++), { points: orderPoints(screws).map((p) => ({ x: round(p.x), y: round(p.y) })) }),
    createNode('drill', at(k++), {
      label: `Pointage Ø${dia} vis M6 (depuis le haut du brut)`,
      depth: 'depth',
      feed: opts.feed ?? 200,
      retract: opts.retract ?? 2,
      peck: opts.peck ?? 3,
      dwell: 0,
    }),
    createNode('spindle', at(k++), { on: false }),
    ...(opts.endAt ? [createNode('move', at(k++), { x: opts.endAt.x, y: opts.endAt.y, z: null })] : []),
    createNode('pause', at(k++), { message: opts.pauseMessage ?? 'Visser les vis M6' }),
  );
  const edges: GraphEdge[] = nodes.slice(1).map((n, i) => ({ id: id(), source: nodes[i]!.id, target: n.id }));
  return { id: id(), name: opts.name ?? 'Pointage vis brut', description: `${screws.length} vis, Ø${dia}, profondeur ${depth} mm`, graph: { nodes, edges }, params, updatedAt: Date.now() };
}

const round = (v: number): number => Math.round(v * 1000) / 1000;
