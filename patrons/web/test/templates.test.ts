import { describe, expect, it } from 'vitest';
import { clampValues, defaults, type Shape } from '../src/sheet/model';
import { equerrePlate, equerrePlateSym } from '../src/templates/equerre-plate';
import { gabaritGoussets } from '../src/templates/gabarit-goussets';
import { TEMPLATES } from '../src/app/templates';

type Hole = Extract<Shape, { kind: 'hole' }>;
const holes = (shapes: Shape[]) => shapes.filter((s): s is Hole => s.kind === 'hole');

describe('templates', () => {
  it('have unique ids and build with their defaults', () => {
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
    for (const t of TEMPLATES) expect(t.build(defaults(t)).length).toBeGreaterThan(0);
  });

  it('places the flat plate holes on 30 mm slot pitch, 15 mm from the edges', () => {
    const [sheet] = equerrePlate.build(defaults(equerrePlate));
    const h = holes(sheet!.shapes);
    expect(h).toHaveLength(6);
    const ox = Math.min(...h.map((p) => p.x)) - 15;
    const oy = Math.min(...h.map((p) => p.y)) - 15;
    const rel = h.map((p) => [p.x - ox, p.y - oy]).sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!);
    expect(rel).toEqual([
      [15, 15],
      [15, 45],
      [15, 75],
      [15, 105],
      [45, 15],
      [75, 15],
    ]);
    expect(h.every((p) => p.d === 6.5)).toBe(true);
  });

  it('mirrors the symmetric plate about the page plate centre', () => {
    const a = holes(equerrePlate.build(defaults(equerrePlate))[0]!.shapes);
    const b = holes(equerrePlateSym.build(defaults(equerrePlateSym))[0]!.shapes);
    const centre = 70 + 45;
    expect(b.map((p) => [2 * centre - p.x, p.y])).toEqual(a.map((p) => [p.x, p.y]));
  });

  it('applies the hole diameter parameter', () => {
    const h = holes(equerrePlate.build({ hole: 5.5, r: 5 })[0]!.shapes);
    expect(h.every((p) => p.d === 5.5)).toBe(true);
  });

  it('keeps the gusset template inside the allowed envelope', () => {
    const v = clampValues(gabaritGoussets, { hole: 6.5, a: 99, b: 200, t: 6 });
    expect(v.a).toBe(30);
    expect(v.b).toBe(90);
    expect(holes(gabaritGoussets.build(v)[0]!.shapes)).toHaveLength(6);
  });
});
