import { describe, expect, it } from 'vitest';
import { parseDxf } from '@toolbox/cnc-stock';
import { derive, layoutDxf, placeMarks, pointingAnchor } from '../src/shared/prep';
import { seededProject } from './helpers';

describe('layout DXF', () => {
  it('mark = part DXF origin after rotation and move', () => {
    const p = seededProject();
    const part = { ...p.parts[0]!, origin: { x: 10, y: 20 } };
    const proj = { ...p, parts: [part], instances: [{ ...p.instances[0]!, x: 100, y: 0, rotation: 90 }] };
    const d = derive(proj);
    const [m] = placeMarks(proj, d);
    expect(m!.at.x).toBeCloseTo(120, 9);
    expect(m!.at.y).toBeCloseTo(-10, 9);
    expect(m!.label).toBe('Plaque #1  X120 Y-10 R90');
  });

  it('flags a part without a known origin and exports stock + part from the work zero (stock corner)', () => {
    const p = seededProject();
    const d = derive(p);
    expect(pointingAnchor(p, d.stock)).toEqual({ x: -100, y: -100 });
    expect(placeMarks(p, d)[0]!.label).toContain('(coin boite)');
    const r = parseDxf(layoutDxf(p, d));
    expect(r.bbox).toEqual({ minX: 0, minY: 0, maxX: 220, maxY: 170 });
    expect(r.contours.length).toBeGreaterThanOrEqual(2);
  });
});
