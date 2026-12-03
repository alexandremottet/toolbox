import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { rectanglePart } from '@toolbox/cnc-stock';
import { describe, expect, it } from 'vitest';
import { App } from '../src/app/App';
import { runCompute } from '../src/shared/compute/run';
import { PREP_KEY, normalizePrepData, type PrepData, type PrepProject } from '../src/shared/data';
import { addInstance, moveInstance, paste, rotationBlocked } from '../src/shared/prep';
import { seededProject, seededStore, type memoryKv } from './helpers';

const saved = (kv: ReturnType<typeof memoryKv>) => (kv.map.get(PREP_KEY) as PrepData).projects[0]!;

/** Two 100 × 50 plates at x = 0 and x = 300, manual mode; gap 5 + 2 × 6 = 17 between raw rectangles. */
function twoPlates(kind: 'rect' | 'dxf' = 'rect'): PrepProject {
  const p = seededProject();
  return {
    ...p,
    layoutMode: 'manual',
    stockRect: { x: -100, y: -100, w: 600, h: 300 },
    parts: p.parts.map((x) => ({ ...x, kind })),
    instances: [
      { id: 'a', partId: 'part1', x: 0, y: 0, rotation: 0 },
      { id: 'b', partId: 'part1', x: 300, y: 0, rotation: 0 },
    ],
  };
}

async function open(p: PrepProject) {
  const user = userEvent.setup();
  const { store, kv } = seededStore(p);
  render(<App store={store} />);
  await user.click(await screen.findByRole('button', { name: 'Ouvrir Test prépa' }));
  return { user, kv };
}

function dragInstance(k: number, dxPx: number, dyPx: number) {
  const h = screen.getAllByRole('button', { name: 'Pièce Plaque' })[k]!;
  const svg = screen.getByRole('img', { name: 'Plan de la prépa' });
  fireEvent.pointerDown(h, { clientX: 100, clientY: 100 });
  fireEvent.pointerMove(svg, { clientX: 100 + dxPx, clientY: 100 + dyPx });
  fireEvent.pointerUp(svg, { clientX: 100 + dxPx, clientY: 100 + dyPx });
}

describe('tool border', () => {
  it('Ø outil field: default 6, saved, normalized to 0–50', async () => {
    const { user, kv } = await open(seededProject());
    await user.click(screen.getByRole('button', { name: '3 Brut' }));
    const f = screen.getByLabelText('Ø outil (bordure)');
    expect(f).toHaveValue(6);
    await user.clear(f);
    await user.type(f, '8');
    await waitFor(() => expect(saved(kv).params.toolDiameter).toBe(8), { timeout: 2000 });
    const load = (v: unknown) => normalizePrepData({ version: 1, projects: [{ ...seededProject(), params: { ...seededProject().params, toolDiameter: v } }] }).projects[0]!.params.toolDiameter;
    expect(load(undefined)).toBe(6);
    expect(load(-3)).toBe(0);
    expect(load(99)).toBe(50);
    expect(load('x')).toBe(6);
  });

  it('Ø outil also editable in step 1 Pièces, same value', async () => {
    const { user, kv } = await open(seededProject());
    await user.click(screen.getByRole('button', { name: '1 Pièces' }));
    const f = screen.getByLabelText('Ø outil (bordure)');
    await user.clear(f);
    await user.type(f, '4');
    await waitFor(() => expect(saved(kv).params.toolDiameter).toBe(4), { timeout: 2000 });
    await user.click(screen.getByRole('button', { name: '3 Brut' }));
    expect(screen.getByLabelText('Ø outil (bordure)')).toHaveValue(4);
  });

  it('canvas draws a 2T band around every instance, none at T = 0', async () => {
    await open(twoPlates());
    const bands = screen.getAllByTestId('tool-border');
    expect(bands).toHaveLength(2);
    expect(bands[0]).toHaveAttribute('stroke-width', '12');
    expect(bands[0]).toHaveAttribute('stroke-linejoin', 'round');
  });

  it('no band when T = 0', async () => {
    const p = seededProject();
    await open({ ...p, params: { ...p.params, toolDiameter: 0 } });
    expect(screen.queryByTestId('tool-border')).toBeNull();
  });

  it('fill places fewer parts with a tool border', () => {
    const parts = [{ ...seededProject().parts[0]!, quantity: 1 }];
    const params = { ...seededProject().params, fillW: 550, fillH: 230 };
    const n = (T: number) => runCompute({ kind: 'fill', mode: 'grid', parts, params: { ...params, toolDiameter: T } }).count ?? 0;
    const free = (T: number) => runCompute({ kind: 'fill', mode: 'free', parts, params: { ...params, toolDiameter: T } }).count ?? 0;
    expect(n(20)).toBeLessThan(n(0));
    expect(free(20)).toBeLessThan(free(0));
  }, 30000);
});

describe('overlap blocking (rectangles)', () => {
  it('pure: move stops at contact, paste / add land free, rotation refused, DXF free', () => {
    const p = twoPlates();
    expect(moveInstance(p, 'a', 1000, 0).instances[0]).toMatchObject({ x: 194, y: 0 });
    // Slides: Y keeps its move while X is stopped.
    expect(moveInstance(p, 'a', 1000, 20).instances[0]).toMatchObject({ x: 194, y: 20 });
    const near = moveInstance(p, 'a', 150, 0);
    expect(rotationBlocked(near, 'a', 90)).toBe(false);
    const close = { ...p, instances: [p.instances[0]!, { ...p.instances[1]!, x: 0, y: 70 }] };
    expect(rotationBlocked(close, 'a', 90)).toBe(true);
    const pasted = paste(p, { partId: 'part1', rotation: 0 }, { x: 0, y: 0 })!;
    const b = pasted.project.instances.at(-1)!;
    expect(Math.abs(b.x) >= 106 - 1e-6 || Math.abs(b.y) >= 56 - 1e-6).toBe(true);
    const added = addInstance(p, 'part1').project.instances.at(-1)!;
    expect(added.x !== 0 || added.y !== 0).toBe(true);
    const off = { ...p, params: { ...p.params, blockOverlap: false } };
    expect(moveInstance(off, 'a', 1000, 0).instances[0]).toMatchObject({ x: 1000 });
    expect(moveInstance(twoPlates('dxf'), 'a', 300, 0).instances[0]).toMatchObject({ x: 300 });
  });

  it('drag into another rectangle stops at contact', async () => {
    const { kv } = await open(twoPlates());
    await userEvent.setup().click(screen.getByRole('button', { name: '2 Agencement' }));
    expect(screen.getByLabelText('Bloquer le chevauchement')).toBeChecked();
    dragInstance(0, 20000, 0);
    await waitFor(() => expect(saved(kv).instances[0]).toMatchObject({ x: 194, y: 0 }), { timeout: 2000 });
    expect(screen.queryByText(/Pièces 1 et 2/)).toBeNull();
  });

  it('duplicate lands on a free spot', async () => {
    const { user, kv } = await open(twoPlates());
    await user.click(screen.getByRole('button', { name: '2 Agencement' }));
    await user.click(screen.getAllByRole('button', { name: 'Pièce Plaque' })[0]!);
    await user.click(screen.getByRole('button', { name: 'Dupliquer' }));
    await waitFor(() => expect(saved(kv).instances).toHaveLength(3), { timeout: 2000 });
    expect(screen.queryByText(/Pièces \d et \d/)).toBeNull();
  });

  it('a DXF instance still overlaps freely, with a warning', async () => {
    const p = twoPlates('dxf');
    const { user } = await open({ ...p, parts: p.parts.map((x) => ({ ...x, contours: rectanglePart(100, 50).contours })) });
    await user.click(screen.getByRole('button', { name: '2 Agencement' }));
    await user.click(screen.getAllByRole('button', { name: 'Pièce Plaque' })[0]!);
    await user.click(screen.getByRole('button', { name: 'Dupliquer' }));
    expect(within(screen.getByLabelText('Violations')).getByText(/Pièces 1 et 3/)).toBeInTheDocument();
  });

  it('±90° refused with a toast when it would overlap', async () => {
    const p = twoPlates();
    const { user } = await open({ ...p, instances: [p.instances[0]!, { ...p.instances[1]!, x: 0, y: 70 }] });
    await user.click(screen.getByRole('button', { name: '2 Agencement' }));
    await user.click(screen.getAllByRole('button', { name: 'Pièce Plaque' })[0]!);
    await user.click(screen.getByRole('button', { name: '+90°' }));
    expect(await screen.findByText('Rotation impossible : chevauchement')).toBeInTheDocument();
    expect((screen.getByLabelText('Angle') as HTMLInputElement).value).toBe('0');
  });
});
