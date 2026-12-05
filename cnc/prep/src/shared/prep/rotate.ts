import type { Rect } from '@toolbox/cnc-stock';
import type { PrepProject } from '../data';
import { norm } from './instances';

const r6 = (v: number): number => +v.toFixed(6);

/** Stock, parts and screws turned 90° CCW as one piece; front-left corner kept, to the nearest hole in grid mode so screws stay on the parts. */
export function rotateStock(project: PrepProject, stock: Rect | null): PrepProject {
  if (!stock) return project;
  const pitch = project.params.pitch;
  const grid = project.stockMode === 'grid';
  const q = (v: number): number => (grid ? Math.round(v / pitch) * pitch : v);
  // p → (−y, x) + t
  const tx = q(stock.x + stock.y + stock.h);
  const ty = q(stock.y - stock.x);
  const turnKey = (key: string): string => {
    const [i, j] = key.split(',').map(Number) as [number, number];
    return `${Math.round(-j + tx / pitch)},${Math.round(i + ty / pitch)}`;
  };
  const s = project.stockRect;
  const stockRect = s ? { x: r6(-(s.y + s.h) + tx), y: r6(s.x + ty), w: s.h, h: s.w } : null;
  const p = project.params;
  const fill = project.layoutMode === 'fill';
  return {
    ...project,
    instances: project.instances.map((i) => ({ ...i, x: r6(-i.y + tx), y: r6(i.x + ty), rotation: norm(i.rotation + 90) })),
    stockRect,
    disabledScrews: grid ? project.disabledScrews.map(turnKey) : project.disabledScrews,
    manualScrews: grid ? project.manualScrews.map(turnKey) : project.manualScrews,
    params: fill ? { ...p, fillW: p.fillH, fillH: p.fillW, ...(stockRect && p.fillX !== null && p.fillY !== null ? { fillX: stockRect.x, fillY: stockRect.y } : {}) } : p,
  };
}
