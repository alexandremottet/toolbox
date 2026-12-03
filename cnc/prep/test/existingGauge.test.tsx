import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../src/app/App';
import { runCompute } from '../src/shared/compute/run';
import { type PrepData, PREP_KEY, type PrepProject, createPrepStore, normalizePrepData } from '../src/shared/data';
import { existingFrom, gaugeFor, jigOf, snapToAnchor, stockAnchor, workZero } from '../src/shared/prep';
import { memoryKv, seededProject } from './helpers';

/** Seeded jig: stock (-60, -60) 220 × 170, corner hole (-100, -100), so the corner is 40 mm from it. */
const source = (): PrepProject => ({ ...seededProject(), id: 'old', name: 'Ancien' });
const fresh = (): PrepProject => ({ ...seededProject(), id: 'new', name: 'Nouveau', stockRect: { x: -20, y: -20, w: 300, h: 150 } });

describe('existing jig', () => {
  it('reads the offset and arms from the derived jig of a project', () => {
    expect(jigOf(source())).toMatchObject({ corner: 'bl', style: 'L', pitch: 50, offsetX: 40, offsetY: 40, armX: 220, armY: 170 });
    const e = existingFrom(source())!;
    expect(e).toMatchObject({ source: 'project', projectId: 'old', projectName: 'Ancien', offsetX: 40 });
    // A project reusing a jig passes the same jig on.
    expect(jigOf({ ...fresh(), gauge: { ...fresh().gauge, existing: e } })).toMatchObject({ offsetX: 40, offsetY: 40, armX: 220, armY: 170 });
  });

  it('constrains the stock to a grid hole + offset, and keeps the work zero on the stock corner', () => {
    const e = existingFrom(source())!;
    const p: PrepProject = { ...fresh(), gauge: { ...fresh().gauge, existing: e } };
    expect(stockAnchor(p)).toEqual({ corner: 'bl', x: 40, y: 40 });
    const r = runCompute({ kind: 'minimum', instances: [{ part: { id: 'part1', name: 'Plaque', contours: p.parts[0]!.contours }, x: 0, y: 0, rotation: 0 }], params: p.params, anchor: stockAnchor(p) });
    expect(r.stockRect).not.toBeNull();
    expect([((r.stockRect!.x % 50) + 50) % 50, ((r.stockRect!.y % 50) + 50) % 50]).toEqual([40, 40]);
    const placed = { ...p, stockRect: r.stockRect, instances: p.instances.map((i, k) => ({ ...i, ...r.placed![k]! })) };
    const g = gaugeFor(placed, r.stockRect)!;
    expect(g.warnings.filter((w) => w.includes('décalé'))).toEqual([]);
    expect([g.holeColumnX, g.holeRowY]).toEqual([r.stockRect!.x - 40, r.stockRect!.y - 40]);
    expect(workZero(placed, r.stockRect)).toEqual({ x: r.stockRect!.x, y: r.stockRect!.y });
    // Off by 5 mm: flagged.
    const off = { ...r.stockRect!, x: r.stockRect!.x + 5 };
    expect(gaugeFor({ ...placed, stockRect: off }, off)!.warnings.some((w) => w.includes('décalé du patron existant de 5 mm en X'))).toBe(true);
  });

  it('fill mode: a fixed position that misses the jig snaps onto it', () => {
    const e = existingFrom(source())!;
    const p = fresh();
    const params = { ...p.params, fillW: 300, fillH: 200, fillX: 3, fillY: 52 };
    const r = runCompute({ kind: 'fill', mode: 'grid', parts: p.parts, params, anchor: { corner: e.corner, x: 40, y: 40 } });
    expect(r.stockRect).toMatchObject({ x: -10, y: 40 });
    expect(snapToAnchor({ x: 0, y: 0, w: 100, h: 80 }, { corner: 'tr', x: 10, y: 0 }, 50)).toEqual({ x: 10, y: 20 });
  });

  it('manual offset: the jig holes sit at the stock corner minus the offset, its corner wins', () => {
    const e = { ...existingFrom(source())!, source: 'manual' as const, projectId: null, corner: 'tr' as const, offsetX: 12, offsetY: 14 };
    const p: PrepProject = { ...fresh(), stockRect: { x: -12, y: -14, w: 100, h: 50 }, gauge: { ...fresh().gauge, existing: e } };
    expect(stockAnchor(p)).toEqual({ corner: 'tr', x: 38, y: 36 });
    const g = gaugeFor(p, p.stockRect)!;
    expect([g.holeColumnX, g.holeRowY]).toEqual([100, 50]);
    expect(workZero(p, p.stockRect)).toEqual({ x: 88, y: 36 });
  });

  it('old data and broken values normalize to a new jig', () => {
    const { existing: _, ...gauge } = source().gauge;
    const load = (existing: unknown) => normalizePrepData({ version: 1, projects: [{ ...source(), gauge: { ...gauge, existing } }] }).projects[0]!.gauge.existing;
    expect(normalizePrepData({ version: 1, projects: [{ ...source(), gauge }] }).projects[0]!.gauge.existing).toBeNull();
    expect(load('x')).toBeNull();
    expect(load({ source: 'manual', offsetX: 'a', offsetY: 3 })).toBeNull();
    expect(load({ source: 'project', projectId: 'old', projectName: 'Ancien', offsetX: 40, offsetY: 41, armX: 220, armY: 170, corner: 'zz', pitch: 50 })).toMatchObject({
      source: 'project',
      projectId: 'old',
      corner: 'bl',
      offsetX: 40,
      offsetY: 41,
      style: 'L',
    });
  });

  it('gauge step: picks the jig of another project', async () => {
    const user = userEvent.setup();
    const kv = memoryKv({ version: 1, projects: [source(), fresh()] } satisfies PrepData);
    render(<App store={createPrepStore(kv)} />);
    await user.click(await screen.findByRole('button', { name: 'Ouvrir Nouveau' }));
    await user.click(screen.getByRole('button', { name: '4 Patron' }));
    await user.click(screen.getByRole('button', { name: 'Patron existant' }));
    await user.selectOptions(screen.getByLabelText('Patron de'), 'Ancien');
    expect(await screen.findByTestId('existing-summary')).toHaveTextContent('Patron de « Ancien » : L, coin avant gauche, pas 50 mm, coin du brut à X 40 / Y 40 mm');
    expect(screen.getByText(/Rien à imprimer/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Plaque support sous le brut')).toBeNull();
    await waitFor(() => expect((kv.map.get(PREP_KEY) as PrepData).projects.find((p) => p.id === 'new')!.gauge.existing).toMatchObject({ source: 'project', projectId: 'old', offsetX: 40 }), { timeout: 2000 });
    await user.click(screen.getByRole('button', { name: 'Nouveau patron' }));
    expect(screen.queryByTestId('existing-summary')).toBeNull();
  });
});
