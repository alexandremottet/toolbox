// Layout DXF for the CAD/CAM side: stock, screws, placed parts and a placing mark per instance, from the work zero (stock corner the jig locates).
import { type DxfLayer, type Vec2, transform, writeDxf } from '@toolbox/cnc-stock';
import type { PrepProject } from '../data';
import { type Derived, jigCorner } from './derive';
import { CORNER_LABEL, refHoleOf, workZero } from './program';

const f = (v: number): string => String(Math.round(v * 1000) / 1000 || 0);
const cross = (c: Vec2, r: number): [Vec2, Vec2][] => [
  [{ x: c.x - r, y: c.y }, { x: c.x + r, y: c.y }],
  [{ x: c.x, y: c.y - r }, { x: c.x, y: c.y + r }],
];

/** Where the part's DXF origin lands and the label to place the real body: rotate R about its origin, then move it to (X, Y). */
export function placeMarks(project: PrepProject, d: Pick<Derived, 'instances' | 'instanceIds'>, origin: Vec2 = { x: 0, y: 0 }): { at: Vec2; rotation: number; label: string }[] {
  const count = new Map<string, number>();
  return d.instances.map((inst, k) => {
    const partId = project.instances.find((i) => i.id === d.instanceIds[k])?.partId;
    const o = project.parts.find((p) => p.id === partId)?.origin;
    const w = transform({ x: -(o?.x ?? 0), y: -(o?.y ?? 0) }, inst.rotation, inst);
    const at = { x: w.x - origin.x, y: w.y - origin.y };
    const n = (count.get(inst.part.name) ?? 0) + 1;
    count.set(inst.part.name, n);
    return { at, rotation: inst.rotation, label: `${inst.part.name} #${n}  X${f(at.x)} Y${f(at.y)} R${f(inst.rotation)}${o ? '' : ' (coin boite)'}` };
  });
}

export function layoutDxf(project: PrepProject, d: Derived): string {
  const p = project.params;
  const grid = project.stockMode === 'grid';
  const o = workZero(project, d.stock);
  const rel = (v: Vec2): Vec2 => ({ x: v.x - o.x, y: v.y - o.y });
  const marks = placeMarks(project, d, o);
  const s = d.stock && { ...rel(d.stock), w: d.stock.w, h: d.stock.h };
  const layers: DxfLayer[] = [
    {
      name: 'ORIGINE',
      color: 1,
      lines: cross({ x: 0, y: 0 }, 10),
      texts: [{ at: { x: 2, y: 2 }, height: 4, text: grid ? `X0 Y0 = coin ${CORNER_LABEL[jigCorner(project)]} du brut (patron au trou ${refHoleOf(project, d.stock).i}, ${refHoleOf(project, d.stock).j})` : 'X0 Y0 = origine du plan' }],
    },
    {
      name: 'BRUT',
      color: 7,
      contours: s ? [[{ x: s.x, y: s.y }, { x: s.x + s.w, y: s.y }, { x: s.x + s.w, y: s.y + s.h }, { x: s.x, y: s.y + s.h }]] : [],
      texts: s ? [{ at: { x: s.x + 2, y: s.y - 6 }, height: 4, text: `Brut ${f(s.w)} x ${f(s.h)} x ${f(p.thickness)}` }] : [],
    },
    { name: 'PIECES', color: 3, contours: d.instances.flatMap((i) => i.part.contours.map((c) => c.map((q) => rel(transform(q, i.rotation, i))))) },
    {
      name: 'VIS',
      color: 5,
      circles: grid ? d.chosen.flatMap((v) => [{ c: rel(v), d: p.headDiameter }, { c: rel(v), d: project.pointing.drillDiameter }]) : [],
    },
    {
      name: 'REPERES',
      color: 6,
      lines: marks.flatMap((m) => {
        const a = (m.rotation * Math.PI) / 180;
        return [...cross(m.at, 3), [m.at, { x: m.at.x + 15 * Math.cos(a), y: m.at.y + 15 * Math.sin(a) }] as [Vec2, Vec2]];
      }),
      texts: marks.map((m) => ({ at: { x: m.at.x + 2, y: m.at.y + 2 }, height: 3, text: m.label })),
    },
  ];
  return writeDxf(layers);
}
