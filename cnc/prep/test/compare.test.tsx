import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { rectanglePart } from '@toolbox/cnc-stock';
import { describe, expect, it } from 'vitest';
import { App } from '../src/app/App';
import { PREP_KEY, createPrepStore, exportAll, exportProject, mergeProject, newPrepProject, normalizePrepData, parseAll, parseProject, type PrepData, type PrepProject } from '../src/shared/data';
import { derive, screwKey } from '../src/shared/prep';
import { memoryKv, seededProject } from './helpers';

// Standard stock 550 x 230 at (25, 35); 4 jef(e) vs 2 tod(o) as rectangles.
const STOCK = { x: 25, y: 35, w: 550, h: 230 };
function job(id: string, name: string, w: number, h: number, at: [number, number][]): PrepProject {
  const sp = rectanglePart(w, h, name, `${id}-part`);
  const base = newPrepProject(name);
  return {
    ...base,
    id,
    parts: [{ id: sp.id, name, kind: 'rect', contours: sp.contours, quantity: at.length }],
    instances: at.map(([x, y], k) => ({ id: `${id}-i${k}`, partId: sp.id, x, y, rotation: 0 })),
    stockRect: { ...STOCK },
    params: { ...base.params, screwFootprint: 12, toolDiameter: 0 },
  };
}
const jef = () => job('jef', 'jef', 260, 100, [[30, 40], [310, 40], [30, 160], [310, 160]]);
const tod = () => job('tod', 'tod', 520, 80, [[40, 60], [40, 160]]);

async function openCompare(projects: PrepProject[]) {
  const user = userEvent.setup();
  const kv = memoryKv({ version: 1, projects } satisfies PrepData);
  render(<App store={createPrepStore(kv)} />);
  await user.click(await screen.findByRole('button', { name: 'Comparer…' }));
  await user.click(screen.getByRole('button', { name: 'Comparer' }));
  return { user, kv };
}

describe('compare two projects', () => {
  it('shows the comparison table and the overlay', async () => {
    await openCompare([jef(), tod()]);
    const t = screen.getByRole('table', { name: 'Comparaison' });
    const cell = (label: string) => within(t).getByText(label).closest('tr')!;
    expect(within(cell('Taille du brut')).getByText('oui')).toBeInTheDocument();
    expect(within(cell('Position du brut')).getByText('oui')).toBeInTheDocument();
    expect(within(cell('Vis seulement A / B')).getAllByRole('cell')[0]).toHaveTextContent(/\d+/);
    expect(within(cell('Trous valides pour les deux')).getByText('13')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Superposition des deux projets' })).toBeInTheDocument();
    expect(screen.getByTestId('same-params')).toBeInTheDocument();
  });

  it('different stock position: says so, no shared drilling', async () => {
    await openCompare([jef(), { ...tod(), stockRect: { ...STOCK, x: 30 } }]);
    expect(screen.getByTestId('not-aligned')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Appliquer aux deux projets' })).toBeNull();
  });

  it('same drilling applied: both derive to the same stock and screws, no violation, one program each', async () => {
    const { user, kv } = await openCompare([jef(), tod()]);
    expect(screen.getByTestId('shared-count')).toHaveTextContent('13 vis communes');
    await user.click(screen.getByRole('button', { name: 'Appliquer aux deux projets' }));
    await user.click(screen.getByRole('button', { name: 'Oui' }));
    await waitFor(() => expect((kv.map.get(PREP_KEY) as PrepData | undefined)?.projects[0]?.sharedWith).toBeDefined(), { timeout: 2000 });
    const [a, b] = normalizePrepData(kv.map.get(PREP_KEY)).projects as [PrepProject, PrepProject];
    const da = derive(a);
    const db = derive(b);
    expect(da.stock).toEqual(db.stock);
    expect(da.chosen.map(screwKey).sort()).toEqual(db.chosen.map(screwKey).sort());
    expect(da.chosen).toHaveLength(13);
    expect(da.violations).toEqual([]);
    expect(db.violations).toEqual([]);
    expect(a.sharedWith).toEqual({ projectId: 'tod', sameDrilling: true });
    expect(b.sharedWith).toEqual({ projectId: 'jef', sameDrilling: true });
    const ta = a.templates.find((t) => t.id === a.pointing.templateId)!;
    const tb = b.templates.find((t) => t.id === b.pointing.templateId)!;
    expect(ta.id).not.toBe(tb.id);
    expect(ta.graph).toEqual(tb.graph);
    await user.click(screen.getByRole('button', { name: '← Projets' }));
    await user.click(screen.getByRole('button', { name: 'Ouvrir jef' }));
    expect(screen.getByTestId('shared-with')).toHaveTextContent('Patron et perçage communs avec tod');
  });
});

describe('sharedWith and backups', () => {
  it('normalize keeps a valid sharedWith, drops a dangling or self link', () => {
    const a = { ...jef(), sharedWith: { projectId: 'tod', sameDrilling: true } };
    const b = { ...tod(), sharedWith: { projectId: 'ghost', sameDrilling: true } };
    const c = { ...seededProject(), sharedWith: { projectId: 'proj1', sameDrilling: 'yes' } };
    const out = normalizePrepData({ version: 1, projects: [a, b, c] }).projects;
    expect(out[0]!.sharedWith).toEqual({ projectId: 'tod', sameDrilling: true });
    expect(out[1]!.sharedWith).toBeUndefined();
    expect(out[2]!.sharedWith).toBeUndefined();
    expect(normalizePrepData({ version: 1, projects: [{ ...jef(), sharedWith: { projectId: 'tod', sameDrilling: 1 } }, tod()] }).projects[0]!.sharedWith).toEqual({ projectId: 'tod', sameDrilling: false });
  });

  it('export all → import all gives the normalized data', () => {
    const d = normalizePrepData({ version: 1, projects: [jef(), { ...tod(), sharedWith: { projectId: 'jef', sameDrilling: true } }] });
    expect(parseAll(exportAll(d))).toEqual(d);
    expect(JSON.parse(exportAll(d)).kind).toBe('cnc-prep-data');
  });

  it('garbage files are rejected', () => {
    for (const t of ['nope', '{}', '[]', JSON.stringify({ kind: 'cnc-prep-data', version: 2, data: {} }), JSON.stringify({ version: 1, projects: [] })]) expect(() => parseAll(t)).toThrow();
    expect(() => parseProject(JSON.stringify({ kind: 'cnc-prep-project', version: 1, project: { name: 'no id' } }))).toThrow();
    expect(() => parseProject(exportAll({ version: 1, projects: [] }))).toThrow();
  });

  it('single project import replaces by id, else appends', () => {
    const d: PrepData = { version: 1, projects: [jef(), tod()] };
    const renamed = parseProject(exportProject({ ...jef(), name: 'jef v2' }));
    const m = mergeProject(d, renamed);
    expect(m.projects.map((p) => p.name)).toEqual(['jef v2', 'tod']);
    expect(mergeProject(d, { ...renamed, id: 'new' }).projects).toHaveLength(3);
  });

  it('UI: import a project file replaces it, garbage backup shows a toast, backup import asks first', async () => {
    const user = userEvent.setup();
    const kv = memoryKv({ version: 1, projects: [jef()] } satisfies PrepData);
    render(<App store={createPrepStore(kv)} />);
    const file = (text: string) => new File([text], 'x.json', { type: 'application/json' });
    await user.upload(await screen.findByLabelText('Fichier de projet'), file(exportProject({ ...jef(), name: 'jef importé' })));
    expect(await screen.findByLabelText('Nom de jef importé')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    await user.upload(screen.getByLabelText('Fichier de sauvegarde'), file('garbage'));
    expect(await screen.findByText(/Import impossible/)).toBeInTheDocument();
    await user.upload(screen.getByLabelText('Fichier de sauvegarde'), file(exportAll({ version: 1, projects: [tod()] })));
    await user.click(await screen.findByRole('button', { name: 'Oui' }));
    expect(await screen.findByLabelText('Nom de tod')).toBeInTheDocument();
    expect(screen.queryByLabelText('Nom de jef importé')).toBeNull();
  });
});
