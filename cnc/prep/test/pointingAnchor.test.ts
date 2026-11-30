import { describe, expect, it } from 'vitest';
import { parseProgramFile } from '@toolbox/cnc-core';
import { buildPointing, derive, pointingAnchor, pointingProgramFile, stockCornerFromAnchor } from '../src/shared/prep';
import { seededProject } from './helpers';

describe('pointing origin', () => {
  it('points and meta are relative to the jig corner hole', () => {
    const p = seededProject();
    const d = derive(p);
    const a = pointingAnchor(p, d.stock);
    const t = buildPointing(p, d.chosen, a);
    const pts = (t.graph.nodes.find((n) => n.type === 'points')!.data as { points: { x: number; y: number }[] }).points;
    expect(pts.map((q) => `${q.x},${q.y}`).sort()).toEqual(d.chosen.map((s) => `${s.x - a.x},${s.y - a.y}`).sort());
    const { meta } = parseProgramFile(pointingProgramFile(p, t, d.chosen, d.stock));
    expect(meta!.stock.x).toBe(d.stock!.x - a.x);
    expect(meta!.screws[0]).toEqual({ x: d.chosen[0]!.x - a.x, y: d.chosen[0]!.y - a.y });
    expect(t.graph.nodes.map((n) => n.type)).not.toContain('gridOrigin');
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
