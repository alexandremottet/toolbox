import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { instanceBBox } from '@toolbox/cnc-stock';
import { describe, expect, it } from 'vitest';
import { App } from '../src/app/App';
import { PREP_KEY, type PrepData, type PrepProject } from '../src/shared/data';
import { buildPointing, compileNc, derive, pointingKey, rotateStock, workZero } from '../src/shared/prep';
import { seededProject, seededStore } from './helpers';

const turned = (p: PrepProject): PrepProject => rotateStock(p, derive(p).stock);
/** Screws as offsets from the stock front-left corner, turned 90° CCW inside a stock of height `h`. */
const fromCorner = (p: PrepProject) => {
  const d = derive(p);
  return d.chosen.map((s) => ({ x: s.x - d.stock!.x, y: s.y - d.stock!.y }));
};
const sorted = (v: { x: number; y: number }[]) => v.map((q) => `${Math.round(q.x)},${Math.round(q.y)}`).sort();

describe('turning the stock', () => {
  it('swaps the stock sides and keeps the parts inside', () => {
    const p = seededProject();
    const t = turned(p);
    const d = derive(t);
    expect([d.stock!.w, d.stock!.h]).toEqual([p.stockRect!.h, p.stockRect!.w]);
    const b = instanceBBox(d.instances[0]!);
    expect([Math.round(b.maxX - b.minX), Math.round(b.maxY - b.minY)]).toEqual([50, 100]);
    expect(b.minX).toBeGreaterThan(d.stock!.x);
    expect(b.maxY).toBeLessThan(d.stock!.y + d.stock!.h);
  });

  it('keeps every screw at the same place on the stock', () => {
    const p = seededProject();
    const before = fromCorner(p);
    expect(before.length).toBeGreaterThan(0);
    const h = derive(p).stock!.h;
    expect(sorted(fromCorner(turned(p)))).toEqual(sorted(before.map((s) => ({ x: h - s.y, y: s.x }))));
    expect(derive(turned(p)).violations).toEqual(derive(p).violations);
  });

  it('keeps a removed screw removed', () => {
    const p = seededProject();
    const first = derive(p).chosen[0]!;
    const off = { ...p, disabledScrews: [`${first.i},${first.j}`] };
    expect(derive(turned(off)).chosen).toHaveLength(derive(off).chosen.length);
  });

  it('comes back to the same stock size after four turns', () => {
    const p = seededProject();
    const t = turned(turned(turned(turned(p))));
    expect([t.stockRect!.w, t.stockRect!.h]).toEqual([p.stockRect!.w, p.stockRect!.h]);
    expect(t.instances[0]!.rotation).toBe(0);
    expect(derive(t).chosen).toHaveLength(derive(p).chosen.length);
  });

  it('the button swaps the stock width and height', async () => {
    const user = userEvent.setup();
    const { store, kv } = seededStore();
    render(<App store={store} />);
    await user.click(await screen.findByRole('button', { name: 'Ouvrir Test prépa' }));
    await user.click(screen.getByRole('button', { name: '3 Brut' }));
    await user.click(screen.getByRole('button', { name: 'Tourner le brut de 90°' }));
    expect(screen.getByLabelText('Brut largeur')).toHaveValue(170);
    expect(screen.getByLabelText('Brut hauteur')).toHaveValue(220);
    await waitFor(() => expect((kv.map.get(PREP_KEY) as PrepData).projects[0]!.instances[0]!.rotation).toBe(90));
  });
});

describe('end of the pointing program', () => {
  const withEnd = (): PrepProject => {
    const p = seededProject();
    return { ...p, pointing: { ...p.pointing, endX: -30, endY: 250 } };
  };

  it('the bit goes to the chosen point after the last hole, before the pause', () => {
    const p = withEnd();
    const d = derive(p);
    const t = buildPointing(p, d.chosen, workZero(p, d.stock));
    expect(t.graph.nodes.map((n) => n.type).slice(-3)).toEqual(['spindle', 'move', 'pause']);
    const nc = compileNc(t);
    expect(nc.errors).toEqual([]);
    expect(nc.gcode.indexOf('G0 X-30 Y250')).toBeGreaterThan(nc.gcode.indexOf('M5'));
    expect(nc.gcode.indexOf('G0 X-30 Y250')).toBeLessThan(nc.gcode.indexOf('M0'));
  });

  it('no end point, no move', () => {
    const p = seededProject();
    const d = derive(p);
    expect(buildPointing(p, d.chosen, workZero(p, d.stock)).graph.nodes.map((n) => n.type)).not.toContain('move');
  });

  it('changing the end point marks the generated program as out of date', async () => {
    const user = userEvent.setup();
    const { store } = seededStore();
    render(<App store={store} />);
    await user.click(await screen.findByRole('button', { name: 'Ouvrir Test prépa' }));
    await user.click(screen.getByRole('button', { name: '5 Travail' }));
    await user.click(screen.getByRole('button', { name: 'Générer le programme de pointage' }));
    expect(screen.queryByRole('alert')).toBeNull();
    await user.type(screen.getByLabelText('Fin du pointage, X'), '-30');
    expect(await screen.findByRole('alert')).toHaveTextContent('la fin du pointage');
  });

  it('a project saved before the end point existed has none', () => {
    const p = seededProject();
    const d = derive(p);
    const z = workZero(p, d.stock);
    expect(pointingKey(d.chosen, z, p.pointing)).toBe(pointingKey(d.chosen, z));
  });
});
