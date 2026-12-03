import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { defaultData, exportProgramFile, importPointing, newTemplate, parseProgramFile, parseProjectFile } from '@toolbox/cnc-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { PREP_KEY, createPrepStore } from '../src/shared/data';
import * as dl from '../src/shared/ui/download';
import { DXF, memoryKv, seededStore } from './helpers';

vi.mock('../src/shared/ui/download', async (orig) => ({ ...(await orig<typeof dl>()), downloadBytes: vi.fn(), downloadText: vi.fn() }));

beforeEach(() => vi.clearAllMocks());

async function openSeeded() {
  const user = userEvent.setup();
  const { store, kv } = seededStore();
  render(<App store={store} />);
  await user.click(await screen.findByRole('button', { name: 'Ouvrir Test prépa' }));
  return { user, kv };
}

describe('prep app', () => {
  it('creates, renames and deletes projects, persisted under cnc-prep-data', async () => {
    const user = userEvent.setup();
    const kv = memoryKv();
    render(<App store={createPrepStore(kv)} />);
    await user.type(await screen.findByLabelText('Nom du nouveau projet'), 'Lapins');
    await user.click(screen.getByRole('button', { name: 'Nouveau projet' }));
    expect(await screen.findByLabelText('Nom du projet')).toHaveValue('Lapins');
    await user.click(screen.getByRole('button', { name: '← Projets' }));
    const name = await screen.findByLabelText('Nom de Lapins');
    await user.type(name, '!');
    await user.click(screen.getByRole('button', { name: 'Supprimer' }));
    await user.click(screen.getByRole('button', { name: 'Oui' }));
    expect(screen.queryByLabelText(/Nom de Lapins/)).toBeNull();
    await waitFor(() => expect(kv.map.has(PREP_KEY)).toBe(true), { timeout: 2000 });
  });

  it('imports a DXF and shows units, ignored entities and the part', async () => {
    const user = userEvent.setup();
    render(<App store={createPrepStore(memoryKv())} />);
    await user.type(await screen.findByLabelText('Nom du nouveau projet'), 'DXF');
    await user.click(screen.getByRole('button', { name: 'Nouveau projet' }));
    const file = new File([DXF], 'lapin.dxf', { type: 'application/dxf' });
    await user.upload(await screen.findByLabelText('Importer un DXF'), file);
    expect(await screen.findByDisplayValue('lapin')).toBeInTheDocument();
    expect(screen.getByText(/Unités DXF : mm/)).toBeInTheDocument();
    expect(screen.getByText(/Entités ignorées : HATCH ×1/)).toBeInTheDocument();
    expect(screen.getByText(/80\.0 × 40\.0 mm/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ajouter le rectangle' }));
    expect(screen.getByDisplayValue('Rectangle 100 × 50')).toBeInTheDocument();
  });

  it('auto layout finds a stock and screws, and toggling screws updates the violations', async () => {
    const user = userEvent.setup();
    render(<App store={createPrepStore(memoryKv())} />);
    await user.type(await screen.findByLabelText('Nom du nouveau projet'), 'Auto');
    await user.click(screen.getByRole('button', { name: 'Nouveau projet' }));
    await user.click(await screen.findByRole('button', { name: 'Ajouter le rectangle' }));
    await user.click(screen.getByRole('button', { name: '2 Agencement' }));
    await user.click(screen.getByRole('button', { name: 'Agencer auto' }));
    await waitFor(() => expect(screen.getByTestId('stock-size')).toBeInTheDocument(), { timeout: 30000 });
    const count = () => Number(screen.getByTestId('count-screws').textContent);
    expect(count()).toBeGreaterThanOrEqual(4);
    expect(screen.getByTestId('no-violation')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '5 Travail' }));
    const drill = () => Number.parseInt(screen.getByTestId('pointing-count').textContent ?? '', 10);
    const n0 = drill();
    await user.click(screen.getAllByRole('button', { name: /^Vis / })[0]!);
    expect(drill()).toBe(n0 - 1);
    await user.click(screen.getAllByRole('button', { name: /^Vis / })[0]!);
    expect(drill()).toBe(n0);
    await user.click(screen.getByRole('button', { name: '3 Brut' }));
    const before = count();
    const screws = screen.getAllByRole('button', { name: /^Vis / });
    await user.click(screws[0]!);
    expect(count()).toBe(before - 1);
    for (const s of screws.slice(1)) await user.click(s);
    expect(count()).toBe(0);
    expect(within(screen.getByLabelText('Violations')).getByText(/0 vis, minimum 4/)).toBeInTheDocument();
  }, 60000);

  it('fills a given stock: N parts, forced stock, valid screws', async () => {
    const user = userEvent.setup();
    const kv = memoryKv();
    render(<App store={createPrepStore(kv)} />);
    await user.type(await screen.findByLabelText('Nom du nouveau projet'), 'Remplir');
    await user.click(screen.getByRole('button', { name: 'Nouveau projet' }));
    await user.click(await screen.findByRole('button', { name: 'Ajouter le rectangle' }));
    await user.click(screen.getByRole('button', { name: '2 Agencement' }));
    await user.click(screen.getByRole('button', { name: 'Brut donné → max de pièces' }));
    expect(screen.queryByRole('button', { name: 'Agencer auto' })).toBeNull();
    const w = screen.getByLabelText('Brut donné largeur (X)');
    await user.clear(w);
    await user.type(w, '400');
    const h = screen.getByLabelText('Brut donné hauteur (Y)');
    await user.clear(h);
    await user.type(h, '250');
    await user.click(screen.getByRole('button', { name: 'Remplir ce brut' }));
    const n = await screen.findByTestId('fill-count', {}, { timeout: 30000 });
    const count = Number(n.textContent!.replace(/\D/g, ''));
    expect(count).toBeGreaterThanOrEqual(4);
    expect(screen.getByTestId('count-instances')).toHaveTextContent(String(count));
    expect(screen.getByTestId('stock-size')).toHaveTextContent(/^400\.0 × 250\.0/);
    expect(screen.getByTestId('no-violation')).toBeInTheDocument();
    expect(Number(screen.getByTestId('count-screws').textContent)).toBeGreaterThanOrEqual(4);
  }, 60000);

  it('screw footprint field: auto placeholder, value saved, empty = auto', async () => {
    const { user, kv } = await openSeeded();
    await user.click(screen.getByRole('button', { name: '3 Brut' }));
    const f = screen.getByLabelText('Emprise d’une vis (Ø, mm)');
    expect(f).toHaveAttribute('placeholder', 'auto 22');
    await user.type(f, '30');
    const saved = () => (kv.map.get(PREP_KEY) as { projects: { params: { screwFootprint: number | null } }[] }).projects[0]!.params.screwFootprint;
    await waitFor(() => expect(saved()).toBe(30), { timeout: 2000 });
    await user.clear(f);
    await waitFor(() => expect(saved()).toBeNull(), { timeout: 2000 });
  });

  it('rotates and deletes a selected instance', async () => {
    const { user } = await openSeeded();
    await user.click(screen.getByRole('button', { name: '2 Agencement' }));
    await user.click(screen.getByRole('button', { name: 'Pièce Plaque' }));
    await user.click(screen.getByRole('button', { name: '+90°' }));
    expect((screen.getByLabelText('Angle') as HTMLInputElement).value).toBe('90');
    await user.click(screen.getByRole('button', { name: 'Dupliquer' }));
    expect(screen.getByTestId('count-instances')).toHaveTextContent('2');
    await user.click(screen.getByRole('button', { name: 'Supprimer' }));
    expect(screen.getByTestId('count-instances')).toHaveTextContent('1');
  });

  it('downloads the 3MF patron', async () => {
    const { user } = await openSeeded();
    await user.click(screen.getByRole('button', { name: '4 Patron' }));
    expect(screen.getAllByTestId('gauge-piece').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Télécharger le 3MF' }));
    const call = vi.mocked(dl.downloadBytes).mock.calls[0]!;
    expect(call[0]).toMatch(/\.3mf$/);
    expect(call[1].length).toBeGreaterThan(100);
    expect(String.fromCharCode(call[1][0]!, call[1][1]!)).toBe('PK');
    await user.click(screen.getAllByRole('button', { name: /^STL / })[0]!);
    expect(vi.mocked(dl.downloadBytes).mock.calls[1]![0]).toMatch(/\.stl$/);
  });

  it('generates the pointing program, exports .nc and a project file CNC can parse', async () => {
    const { user } = await openSeeded();
    await user.click(screen.getByRole('button', { name: '5 Travail' }));
    await user.click(screen.getByRole('button', { name: 'Générer le programme de pointage' }));
    await user.click(await screen.findByRole('button', { name: 'Télécharger le .nc' }));
    const [ncName, nc] = vi.mocked(dl.downloadText).mock.calls[0]!;
    expect(ncName).toMatch(/pointage\.nc$/);
    expect(nc).toContain('M0');
    expect(nc).not.toMatch(/G10|G92/);
    await user.click(screen.getByRole('button', { name: '6 Programmes' }));
    await user.click(screen.getByRole('button', { name: 'Exporter vers CNC' }));
    const [name, text] = vi.mocked(dl.downloadText).mock.calls[1]!;
    expect(name).toBe('Test prépa.cncproj.json');
    const proj = parseProjectFile(text as string);
    expect(proj.id).toBe('proj1');
    expect(proj.name).toBe('Test prépa');
    expect(proj.templates).toHaveLength(1);
    expect(proj.templates[0]!.params.map((p) => p.key)).toEqual(['depth']);
  });

  it('opens the embedded template editor', async () => {
    const { user } = await openSeeded();
    await user.click(screen.getByRole('button', { name: '5 Travail' }));
    await user.click(screen.getByRole('button', { name: 'Générer le programme de pointage' }));
    await user.click(await screen.findByRole('button', { name: 'Éditer le programme' }));
    expect(await screen.findByLabelText('Séquence')).toHaveTextContent('Départ');
    await act(async () => {});
  });

  it('exports the pointing as a program file the CNC app imports as a pointing', async () => {
    const { user } = await openSeeded();
    await user.click(screen.getByRole('button', { name: '5 Travail' }));
    await user.click(screen.getByRole('button', { name: 'Générer le programme de pointage' }));
    const count = Number((await screen.findByTestId('pointing-count')).textContent!.match(/\d+/)![0]);
    await user.click(screen.getByRole('button', { name: 'Exporter le travail' }));
    const [name, text] = vi.mocked(dl.downloadText).mock.calls[0]!;
    expect(name).toBe('Test prépa.cncprog.json');
    const f = parseProgramFile(text as string);
    expect(f.program.kind).toBe('pointing');
    expect(f.program.origin).toMatchObject({ app: 'prep', projectId: 'proj1', projectName: 'Test prépa' });
    expect(f.program.origin!.generatedAt).toBeGreaterThan(0);
    expect(f.meta).toMatchObject({ refHole: { i: 1, j: 1 }, stock: { w: 220, h: 170 }, workZero: { x: 40, y: 40 } });
    expect(f.meta!.screws).toHaveLength(count);
    const r = importPointing(defaultData(), f.program, f.meta);
    expect(r.status).toBe('added');
    expect(r.data.pointings).toHaveLength(1);
  });

  it('exports a program and imports one into the project', async () => {
    const { user } = await openSeeded();
    await user.click(screen.getByRole('button', { name: '6 Programmes' }));
    await user.click(screen.getByRole('button', { name: 'Nouveau programme vierge' }));
    await user.click(await screen.findByRole('button', { name: '← Retour' }));
    await user.click(await screen.findByRole('button', { name: 'Exporter le programme Nouveau programme' }));
    const [name, text] = vi.mocked(dl.downloadText).mock.calls[0]!;
    expect(name).toBe('Test prépa-Nouveau programme.cncprog.json');
    const f = parseProgramFile(text as string);
    expect(f.program.kind).toBeUndefined();
    expect(f.program.origin?.projectId).toBe('proj1');

    const input = screen.getByLabelText('Fichier programme');
    await user.upload(input, new File([exportProgramFile(newTemplate('Depuis CNC'))], 'p.cncprog.json'));
    expect(await screen.findByText('Programme importé')).toBeInTheDocument();
    expect(screen.getByLabelText('Nom du programme Depuis CNC')).toBeInTheDocument();
    await user.upload(screen.getByLabelText('Fichier programme'), new File(['{}'], 'p.cncprog.json'));
    expect(await screen.findByText(/Erreur : Fichier programme invalide/)).toBeInTheDocument();
  });
});
