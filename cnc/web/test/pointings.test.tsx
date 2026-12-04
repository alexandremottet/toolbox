import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { defaultData, defaultKeymap, exportProgramFile, importPointing, newId, newTemplate, type PointingMeta, type Template } from '@toolbox/cnc-core';
import { App } from '../src/app/App';
import { createWebLink } from '../src/shared/link';
import { fakeLink } from './helpers';

const meta: PointingMeta = { refHole: { i: 2, j: 3 }, thickness: 18, stock: { x: -60, y: -60, w: 220, h: 170 }, screws: [{ x: 0, y: 0 }, { x: 50, y: 0 }], pitch: 50 };
const pointing = (name: string): Template => ({ ...newTemplate(name), params: [{ key: 'holeX', label: 'Trou X', default: 2 }], kind: 'pointing', origin: { app: 'prep', projectId: 'prep1', projectName: 'Plaque', generatedAt: Date.UTC(2026, 10, 1, 9, 30), sourceKey: 'k' } });
const fileOf = (t: Template, m?: PointingMeta) => new File([exportProgramFile(t, m)], 'x.cncprog.json', { type: 'application/json' });
const rows = () => screen.queryAllByTestId('pointing-row');

async function openPointings() {
  const user = userEvent.setup();
  const link = createWebLink();
  render(<App link={link} />);
  await user.click(await screen.findByRole('button', { name: 'Pointages' }));
  return { user, link, upload: (f: File) => user.upload(screen.getByLabelText('Fichier programme'), f) };
}

async function editRow(user: ReturnType<typeof userEvent.setup>, link: ReturnType<typeof createWebLink>, idx: number) {
  await user.click(within(rows()[idx]!).getByRole('button', { name: 'Ouvrir' }));
  await user.click(within(await screen.findByLabelText('Palette de blocs')).getByRole('button', { name: /Pause/ }));
  await waitFor(async () => expect((await link.loadData()).data?.pointings[idx]?.graph.nodes.some((n) => n.type === 'pause')).toBe(true));
  await user.click(screen.getByRole('button', { name: '← Retour' }));
}

describe('pointings', () => {
  it('imports, lists, edits, and resolves re-imports', async () => {
    const { user, link, upload } = await openPointings();
    expect(screen.getByText('Aucun pointage.')).toBeInTheDocument();

    await upload(fileOf(pointing('V1'), meta));
    expect(await screen.findByText('Pointage importé')).toBeInTheDocument();
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent('V1');
    expect(rows()[0]).toHaveTextContent(/Prépa : Plaque, généré le/);
    expect(rows()[0]).toHaveTextContent('brut 220×170 mm');
    expect(rows()[0]).toHaveTextContent('2 vis');
    expect(rows()[0]).toHaveTextContent('holeX 2 · holeY 3');

    // untouched → replaced silently
    await upload(fileOf(pointing('V2'), meta));
    expect(await screen.findByText('Pointage remplacé')).toBeInTheDocument();
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent('V2');

    // edit persists
    await editRow(user, link, 0);
    await waitFor(async () => expect((await link.loadData()).data?.pointings[0]?.graph.nodes.some((n) => n.type === 'pause')).toBe(true));
    expect(rows()[0]).toHaveTextContent('modifié');

    // edited → dialog: keep
    await upload(fileOf(pointing('V3'), meta));
    let dialog = await screen.findByRole('dialog', { name: 'Pointage modifié' });
    await user.click(within(dialog).getByRole('button', { name: 'Garder ma version' }));
    expect(await screen.findByText('Version conservée')).toBeInTheDocument();
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toHaveTextContent('V2');

    // both
    await upload(fileOf(pointing('V4'), meta));
    dialog = await screen.findByRole('dialog', { name: 'Pointage modifié' });
    await user.click(within(dialog).getByRole('button', { name: 'Garder les deux' }));
    expect(await screen.findByText('Pointage ajouté en copie')).toBeInTheDocument();
    expect(rows().map((r) => within(r).getAllByRole('button')[0]!.getAttribute('aria-label'))).toEqual(['Ouvrir V2', 'Ouvrir V4 (Prépa)']);

    // the fresh copy is untouched → replaced; then edit it and replace through the dialog
    await upload(fileOf(pointing('V5'), meta));
    await waitFor(() => expect(rows()[1]).toHaveTextContent('V5'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await editRow(user, link, 1);
    await upload(fileOf(pointing('V6'), meta));
    dialog = await screen.findByRole('dialog', { name: 'Pointage modifié' });
    await user.click(within(dialog).getByRole('button', { name: 'Remplacer' }));
    await waitFor(() => expect(rows()[1]).toHaveTextContent('V6'));
    expect(rows()).toHaveLength(2);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // delete
    await user.click(within(rows()[1]!).getByRole('button', { name: 'Supprimer' }));
    await user.click(screen.getByRole('button', { name: 'Oui' }));
    expect(rows()).toHaveLength(1);
  });

  it('sends normal programs to the library and rejects bad files', async () => {
    const { user, upload } = await openPointings();
    await upload(fileOf(newTemplate('Perçage simple')));
    expect(await screen.findByText('Programme ajouté à la bibliothèque')).toBeInTheDocument();
    expect(rows()).toHaveLength(0);
    await upload(new File(['{"kind":"cnc-program","version":1}'], 'x.cncprog.json'));
    expect(await screen.findByText(/Erreur : Fichier programme invalide/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Bibliothèque' }));
    expect(screen.getByRole('button', { name: 'Ouvrir Perçage simple' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Exporter le programme' }).length).toBeGreaterThan(0);
  });
});

describe('pointings on the keyboard', () => {
  const press = (code: string, key = code) => act(() => void fireEvent.keyDown(window, { code, key }));

  function setup(m: PointingMeta = meta) {
    const imported = importPointing(defaultData(), pointing('Pointage plaque'), m);
    const data = imported.data;
    data.settings.machineHome = { x: -2, y: -2, measured: true };
    const tid = data.pointings[0]!.id;
    data.settings.keymap = [
      ...defaultKeymap(),
      { id: newId(), code: 'KeyK', label: 'K', ctrl: false, shift: false, alt: false, meta: false, confirm: false, action: { kind: 'runTemplate', projectId: null, templateId: tid, scope: 'pointings' } },
    ];
    const h = fakeLink();
    h.link.loadData = async () => ({ rev: 1, data });
    return h;
  }

  it('picker lists pointings under Pointages', async () => {
    const h = setup();
    render(<App link={h.link} />);
    await screen.findByText('Idle');
    press('KeyT', 't');
    const last = (await screen.findAllByRole('option')).at(-1)!;
    expect(last).toHaveTextContent('Pointage plaque');
    expect(last).toHaveTextContent('Pointages');
  });

  it('sets the work zero of the chosen pointing in one click', async () => {
    const h = setup({ ...meta, workZero: { x: 24.7, y: -24.7 } });
    const user = userEvent.setup();
    render(<App link={h.link} />);
    await screen.findByText('Idle');
    await user.click(screen.getByRole('button', { name: 'Machine' }));
    const job = screen.getByRole('region', { name: 'Travail' });
    await user.selectOptions(within(job).getByLabelText('Modèle à exécuter'), within(job).getByRole('option', { name: /Pointage plaque/ }));
    expect(job).toHaveTextContent('Patron vissé au trou 2·3');
    await user.click(within(job).getByRole('button', { name: 'Aller au 0 0 du travail' }));
    await user.click(screen.getByRole('button', { name: 'Oui' }));
    const sent = JSON.stringify(h.sent);
    expect(sent).toContain('G90 G0 X24.7 Y-24.7');
    expect(sent).toContain('G10 L20 P1 X0 Y0');
    expect(sent).not.toMatch(/G10 L2 P1/);
  });

  it('a pointings binding opens its param entry', async () => {
    const h = setup();
    render(<App link={h.link} />);
    await screen.findByText('Idle');
    press('KeyK', 'k');
    expect(await screen.findByTestId('entry-overlay')).toHaveTextContent('Pointage plaque');
  });
});
