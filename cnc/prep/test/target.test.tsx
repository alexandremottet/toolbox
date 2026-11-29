import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { boxesClash, instanceBBox, rectContains, rectOfBBox } from '@toolbox/cnc-stock';
import { describe, expect, it } from 'vitest';
import { App } from '../src/app/App';
import { runCompute } from '../src/shared/compute/run';
import { PREP_KEY, normalizePrepData, type PrepData, type PrepProject } from '../src/shared/data';
import { derive, moveInstance, resolveInstances, setParked } from '../src/shared/prep';
import { seededProject, seededStore, type memoryKv } from './helpers';

const saved = (kv: ReturnType<typeof memoryKv>) => (kv.map.get(PREP_KEY) as PrepData).projects[0]!;

const fillParams = (quantity: number, target = true) => {
  const p = seededProject();
  return { parts: [{ ...p.parts[0]!, quantity }], params: { ...p.params, fillW: 300, fillH: 100, fillTarget: target } };
};

/** Project holding the result of a target fill. */
function filled(quantity: number): PrepProject {
  const { parts, params } = fillParams(quantity);
  const r = runCompute({ kind: 'fill', mode: 'grid', parts, params });
  return {
    ...seededProject(),
    parts,
    params,
    layoutMode: 'fill',
    stockRect: r.stockRect,
    instances: r.placed!.map((x, k) => ({ id: `i${k}`, ...x })),
  };
}

describe('fill target (pure)', () => {
  it('target that fits: no parked, message says all placed', () => {
    const { parts, params } = fillParams(2);
    const r = runCompute({ kind: 'fill', mode: 'grid', parts, params });
    expect(r.parked).toBe(0);
    expect(r.target).toBe(2);
    expect(r.count).toBe(2);
    expect(r.placed!.some((x) => x.parked)).toBe(false);
    expect(r.message).toBe('Toutes les pièces placées (2)');
  });

  it('target too big: max placed, rest parked outside the stock, not overlapping, no warning from parked', () => {
    const p = filled(40);
    const parked = p.instances.filter((i) => i.parked);
    const placed = p.instances.filter((i) => !i.parked);
    expect(placed.length).toBeGreaterThan(0);
    expect(placed.length + parked.length).toBe(40);
    const noCap = runCompute({ kind: 'fill', mode: 'grid', parts: p.parts, params: { ...p.params, fillTarget: false } });
    expect(placed.length).toBe(Math.min(40, noCap.count!));
    const boxes = parked.map((i) => instanceBBox({ part: { id: 'part1', name: 'Plaque', contours: p.parts[0]!.contours }, x: i.x, y: i.y, rotation: i.rotation }));
    const stock = p.stockRect!;
    for (const b of boxes) expect(b.minX).toBeGreaterThanOrEqual(stock.x + stock.w);
    for (let a = 0; a < boxes.length; a++) for (let b = a + 1; b < boxes.length; b++) expect(boxesClash(boxes[a]!, boxes[b]!, 0)).toBe(false);
    const d = derive(p);
    expect(d.parked).toHaveLength(parked.length);
    expect(d.instances).toHaveLength(placed.length);
    expect(resolveInstances(p)).toHaveLength(placed.length);
    expect(d.violations).toEqual([]);
    const r = runCompute({ kind: 'fill', mode: 'grid', parts: p.parts, params: p.params });
    expect(r.message).toMatch(/placées, \d+ hors brut/);
    expect(r.variants!.every((v) => v.target === 40 && v.count + (v.parked ?? 0) === 40)).toBe(true);
  });

  it('option off: quantity is not a cap, nothing parked', () => {
    const { parts, params } = fillParams(1, false);
    const r = runCompute({ kind: 'fill', mode: 'grid', parts, params });
    expect(r.count).toBeGreaterThan(1);
    expect(r.parked).toBeUndefined();
    expect(r.placed!.some((x) => x.parked)).toBe(false);
  });

  it('dragging a parked instance into the stock un-parks it; outside it stays parked', () => {
    const base = seededProject();
    const p: PrepProject = {
      ...base,
      layoutMode: 'fill',
      stockRect: { x: -60, y: -60, w: 220, h: 400 },
      instances: [base.instances[0]!, { id: 'pk', partId: 'part1', x: 400, y: 0, rotation: 0, parked: true }],
    };
    const part = { id: 'part1', name: 'Plaque', contours: base.parts[0]!.contours };
    const still = moveInstance(p, 'pk', -10, 0).instances[1]!;
    expect(still.parked).toBe(true);
    const into = moveInstance(p, 'pk', -400, 100).instances[1]!;
    expect(into.parked).toBeUndefined();
    expect(rectContains(p.stockRect!, rectOfBBox(instanceBBox({ part, x: into.x, y: into.y, rotation: 0 })), 1e-6)).toBe(true);
    expect(derive(moveInstance(p, 'pk', -400, 100)).parked).toHaveLength(0);
    expect(derive(p).parked).toHaveLength(1);
  });

  it('setParked toggles: out goes right of the stock, back goes inside', () => {
    const p = { ...seededProject(), layoutMode: 'fill' as const };
    const id = p.instances[0]!.id;
    const out = setParked(p, id, true);
    expect(out.instances[0]!.parked).toBe(true);
    expect(out.instances[0]!.x).toBeGreaterThanOrEqual(p.stockRect!.x + p.stockRect!.w);
    const back = setParked(out, id, false);
    expect(back.instances[0]!.parked).toBeUndefined();
    expect(back.instances[0]!.x).toBeLessThan(p.stockRect!.x + p.stockRect!.w);
  });

  it('normalize keeps the parked flag and fillTarget, defaults off', () => {
    const base = seededProject();
    const load = (inst: unknown, tgt?: unknown) =>
      normalizePrepData({ version: 1, projects: [{ ...base, instances: [inst], params: { ...base.params, fillTarget: tgt } }] }).projects[0]!;
    const i = base.instances[0]!;
    expect(load({ ...i, parked: true }, true).instances[0]!.parked).toBe(true);
    expect(load({ ...i, parked: true }, true).params.fillTarget).toBe(true);
    expect(load({ ...i, parked: 'yes' }).instances[0]!.parked).toBeUndefined();
    expect(load(i).params.fillTarget).toBe(false);
  });
});

describe('fill target (UI)', () => {
  it('checkbox is off by default and persisted; fill parks the rest and lists it in the details', async () => {
    const user = userEvent.setup();
    const p = { ...seededProject(), layoutMode: 'fill' as const };
    const { store, kv } = seededStore({ ...p, parts: [{ ...p.parts[0]!, quantity: 20 }], params: { ...p.params, fillW: 300, fillH: 100 } });
    render(<App store={store} />);
    await user.click(await screen.findByRole('button', { name: 'Ouvrir Test prépa' }));
    await user.click(screen.getByRole('button', { name: '2 Agencement' }));
    const box = screen.getByLabelText('Viser les quantités');
    expect(box).not.toBeChecked();
    await user.click(box);
    await waitFor(() => expect(saved(kv).params.fillTarget).toBe(true), { timeout: 2000 });
    await user.click(screen.getByRole('button', { name: 'Remplir ce brut' }));
    await screen.findByTestId('fill-count', {}, { timeout: 30000 });
    expect(screen.getByTestId('fill-target')).toHaveTextContent(/\/ 20 visées, \d+ hors brut/);
    expect(screen.getByTestId('count-parked')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/placées, \d+ hors brut/);
    expect(screen.getByLabelText('Propositions')).toHaveTextContent(/\d+ \/ 20 · \d+ hors brut/);
    await waitFor(() => expect(saved(kv).instances.filter((i) => i.parked).length).toBeGreaterThan(0), { timeout: 2000 });
    expect(screen.queryByLabelText('Violations')).toBeNull();
  }, 40000);
});
