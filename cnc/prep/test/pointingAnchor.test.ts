import { describe, expect, it } from 'vitest';
import { parseProgramFile } from '@toolbox/cnc-core';
import { buildPointing, derive, pointingAnchor, pointingProgramFile, refHoleOf, stockCornerFromAnchor, workZero } from '../src/shared/prep';
import { seededProject } from './helpers';

describe('pointing origin', () => {
  it('points are in work coordinates, meta relative to the jig corner hole with the work zero offset', () => {
    const p = seededProject();
    const d = derive(p);
    const a = pointingAnchor(p, d.stock);
    const z = workZero(p, d.stock);
    const t = buildPointing(p, d.chosen, z);
    const pts = (t.graph.nodes.find((n) => n.type === 'points')!.data as { points: { x: number; y: number }[] }).points;
    expect(pts.map((q) => `${q.x},${q.y}`).sort()).toEqual(d.chosen.map((s) => `${s.x - z.x},${s.y - z.y}`).sort());
    const { meta } = parseProgramFile(pointingProgramFile(p, t, d.chosen, d.stock));
    expect(meta!.workZero).toEqual({ x: z.x - a.x, y: z.y - a.y });
    expect(meta!.workZero).toEqual(stockCornerFromAnchor(p, d.stock));
    expect(meta!.refHole).toEqual(refHoleOf(p, d.stock));
    expect(meta!.stock.x).toBe(d.stock!.x - a.x);
    expect(meta!.screws[0]).toEqual({ x: d.chosen[0]!.x - a.x, y: d.chosen[0]!.y - a.y });
    expect(t.graph.nodes.map((n) => n.type)).not.toContain('gridOrigin');
  });

  it('a job without screws still exports its work zero', () => {
    const p = seededProject();
    const d = derive(p);
    const t = buildPointing(p, [], workZero(p, d.stock));
    expect(t.graph.nodes.map((n) => n.type)).toEqual(['start']);
    expect(parseProgramFile(pointingProgramFile(p, t, [], d.stock)).meta!.workZero).toEqual(stockCornerFromAnchor(p, d.stock));
  });

  it('stock corner from the origin', () => {
    const p = seededProject();
    expect(stockCornerFromAnchor(p, derive(p).stock)).toEqual({ x: 40, y: 40 });
  });

  it('follows the jig corner', () => {
    const p = seededProject();
    const d = derive(p);
    const bl = pointingAnchor(p, d.stock);
    const tr = pointingAnchor({ ...p, gauge: { ...p.gauge, corner: 'tr' } }, d.stock);
    expect(tr.x).toBeGreaterThan(bl.x);
    expect(tr.y).toBeGreaterThan(bl.y);
  });
});
