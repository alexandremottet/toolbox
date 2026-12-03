import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { createPrepStore } from '../src/shared/data';
import { type PrepProject, normalizePrepData } from '../src/shared/data';
import { derive, gaugeFor } from '../src/shared/prep';
import * as dl from '../src/shared/ui/download';
import { memoryKv, seededProject, seededStore } from './helpers';

vi.mock('../src/features/parts/step', () => ({
  readStepPlate: vi.fn(async () => ({
    outline: [{ x: 10, y: 10 }, { x: 260, y: 10 }, { x: 260, y: 190 }, { x: 10, y: 190 }],
    holes: [[{ x: 50, y: 50 }, { x: 50, y: 60 }, { x: 60, y: 60 }, { x: 60, y: 50 }]],
    contours: [[{ x: 10, y: 10 }, { x: 260, y: 10 }, { x: 260, y: 190 }, { x: 10, y: 190 }], [{ x: 50, y: 50 }, { x: 50, y: 60 }, { x: 60, y: 60 }, { x: 60, y: 50 }]],
    thickness: 4,
    axis: 'z',
  })),
}));
vi.mock('../src/shared/ui/download', async (orig) => ({ ...(await orig<typeof dl>()), downloadBytes: vi.fn(), downloadText: vi.fn() }));

beforeEach(() => vi.clearAllMocks());

/** Seeded plate with a 20 x 10 through hole, 4 mm thick. */
function holed(): PrepProject {
  const p = seededProject();
  const hole = [{ x: 40, y: 20 }, { x: 40, y: 30 }, { x: 60, y: 30 }, { x: 60, y: 20 }];
  return { ...p, parts: [{ ...p.parts[0]!, kind: 'step', thickness: 4, contours: [...p.parts[0]!.contours, hole] }], params: { ...p.params, thickness: 4 } };
}

describe('support plate', () => {
  it('old data keeps no support, new projects and STEP parts normalize', () => {
    const p = holed();
    const { support: _, ...gauge } = p.gauge;
    const out = normalizePrepData({ version: 1, projects: [{ ...p, gauge }] }).projects[0]!;
    expect(out.gauge.support).toBe(false);
    expect(out.gauge.supportThickness).toBe(10);
    expect(out.parts[0]!.kind).toBe('step');
    expect(out.parts[0]!.thickness).toBe(4);
    expect(p.gauge.support).toBe(true);
  });

  it('gaugeFor adds a support with the placed hole relief and raises the jig', () => {
    const p = holed();
    const g = gaugeFor(p, derive(p).stock)!;
    const sup = g.pieces.find((x) => x.name === 'Support')!;
    expect(sup.cutouts).toHaveLength(1);
    expect(sup.cutouts![0]!.every((q) => q.x >= 39 - 1e-6 && q.x <= 61 + 1e-6 && q.y >= 19 - 1e-6 && q.y <= 31 + 1e-6)).toBe(true);
    for (const x of g.pieces.filter((y) => y !== sup)) expect(x.thickness).toBe(14);
    const moved = { ...p, instances: [{ ...p.instances[0]!, x: 10, y: 5, rotation: 90 }] };
    const c = gaugeFor(moved, derive(moved).stock)!.pieces.find((x) => x.name === 'Support')!.cutouts![0]!;
    expect(Math.min(...c.map((q) => q.x))).toBeCloseTo(10 - 30 - 1, 1);
    expect(Math.min(...c.map((q) => q.y))).toBeCloseTo(5 + 40 - 1, 1);
    expect(gaugeFor({ ...p, gauge: { ...p.gauge, support: false } }, derive(p).stock)!.pieces.some((x) => x.name === 'Support')).toBe(false);
  });

  it('gauge step: support toggle and DXF of the patron', async () => {
    const user = userEvent.setup();
    render(<App store={seededStore(holed()).store} />);
    await user.click(await screen.findByRole('button', { name: 'Ouvrir Test prépa' }));
    await user.click(screen.getByRole('button', { name: '4 Patron' }));
    expect(screen.getByText(/^Support \(/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'DXF du patron' }));
    const call = vi.mocked(dl.downloadText).mock.calls[0]!;
    expect(call[0]).toMatch(/-patron\.dxf$/);
    expect(call[1]).toContain('SUPPORT');
    await user.click(screen.getByLabelText('Plaque support sous le brut'));
    expect(screen.queryByText(/^Support \(/)).toBeNull();
  });

  it('imports a STEP plate: outline, through hole, thickness', async () => {
    const user = userEvent.setup();
    const kv = memoryKv();
    render(<App store={createPrepStore(kv)} />);
    await user.type(await screen.findByLabelText('Nom du nouveau projet'), 'PMMA');
    await user.click(screen.getByRole('button', { name: 'Nouveau projet' }));
    await user.upload(await screen.findByLabelText('Importer un STEP'), new File([new Uint8Array([1])], 'facade.step'));
    expect(await screen.findByDisplayValue('facade')).toBeInTheDocument();
    expect(screen.getByText(/250\.0 × 180\.0 mm, 2 contour/)).toBeInTheDocument();
    expect(screen.getByText(/STEP : épaisseur 4\.00 mm, 1 trou/)).toBeInTheDocument();
  });
});
