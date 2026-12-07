import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { defaultData } from '@toolbox/cnc-core';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../src/app/App';
import { fakeLink } from './helpers';

const op = `(op)
(T14 D=4 CR=0 - fraise deux tailles)
G90 G94
G17
G21
T14
S10000 M3
G54
G0 X10 Y0
Z5
G1 Z-1 F300
X20
G0 Z5
M5
M30
`;
const nc = (name: string, text: string) => new File([text], name, { type: 'text/plain' });
const rows = () => screen.queryAllByTestId('nc-row');

async function openNc() {
  const h = fakeLink();
  const user = userEvent.setup();
  render(<App link={h.link} />);
  await screen.findByText('Idle');
  await user.click(screen.getByRole('button', { name: 'Fichiers .nc' }));
  return { ...h, user, upload: (...f: File[]) => user.upload(screen.getByLabelText('Choisir des fichiers G-code'), f) };
}

describe('.nc files', () => {
  it('imports, lists details and checks, replaces by name, deletes', async () => {
    const { user, upload } = await openNc();
    expect(screen.getByText('Aucun fichier.')).toBeInTheDocument();
    await upload(nc('b_2_Contour.nc', op), nc('a_1_Creux.nc', `${op}G10 L2 P1 X0 Y0\n`), nc('setup.nc', '(x)\n(***THIS FILE DOES NOT CONTAIN NC CODE***)\n'));
    expect(await screen.findByText('3 fichiers importés')).toBeInTheDocument();
    expect(rows().map((r) => r.querySelector('.font-medium')!.textContent)).toEqual(['a_1_Creux.nc', 'b_2_Contour.nc', 'setup.nc']);
    expect(rows()[1]).toHaveTextContent('T14 Ø4 · 13 lignes');
    expect(rows()[1]).toHaveTextContent('Z -1…5');
    expect(rows()[0]).toHaveTextContent('G10 modifie l’origine pièce');
    expect(rows()[2]).toHaveTextContent('ne contient pas de G-code');
    expect(within(rows()[2]!).getByRole('button', { name: 'Préparer le lancement' })).toBeDisabled();

    await upload(nc('b_2_Contour.nc', `${op}G0 X0\n`));
    expect(await screen.findByText('b_2_Contour.nc importé')).toBeInTheDocument();
    expect(rows()).toHaveLength(3);
    expect(rows()[1]).toHaveTextContent('14 lignes');

    await user.click(within(rows()[2]!).getByRole('button', { name: 'Supprimer' }));
    await user.click(screen.getByRole('button', { name: 'Oui' }));
    expect(rows()).toHaveLength(2);
  });

  it('takes tool diameters from a Fusion setup sheet imported alongside', async () => {
    const { upload } = await openNc();
    await upload(nc('op.nc', op.replace('(T14 D=4 CR=0 - fraise deux tailles)\n', '')), nc('setup.nc', '(T14 D=4 CR=0 - fraise)\n(***THIS FILE DOES NOT CONTAIN NC CODE***)\n'));
    await screen.findByText('2 fichiers importés');
    expect(rows()[0]).toHaveTextContent('op.nc');
    expect(rows()[0]).toHaveTextContent('T14 Ø4');
  });

  it('runs a file from the machine panel, after confirming its alerts', async () => {
    const { user, upload, sent } = await openNc();
    await upload(nc('a_1_Creux.nc', `${op}G10 L2 P1 X0 Y0\n`));
    await user.click(within(await screen.findByTestId('nc-row')).getByRole('button', { name: 'Préparer le lancement' }));
    const job = await screen.findByRole('region', { name: 'Travail' });
    expect(within(job).getByLabelText('Modèle à exécuter')).toHaveDisplayValue('a_1_Creux.nc');
    expect(await within(job).findByText(/14 lignes de G-code/)).toBeInTheDocument();
    expect(job).toHaveTextContent('G10 modifie l’origine pièce');
    await user.click(within(job).getByRole('button', { name: 'Lancer' }));
    expect(within(job).getByText('Lancer malgré l’alerte ?')).toBeInTheDocument();
    await user.click(within(job).getByRole('button', { name: 'Oui' }));
    await waitFor(() => expect(sent.some((m) => m.t === 'job.start')).toBe(true));
    const start = sent.find((m) => m.t === 'job.start') as { name: string; gcode: string };
    expect(start.name).toBe('a_1_Creux.nc');
    expect(start.gcode).toContain('G1 Z-1 F300');
  });

  it('picks a program from the keyboard, confirms, and streams it', async () => {
    const h = fakeLink();
    const user = userEvent.setup();
    h.link.loadData = async () => {
      const data = defaultData();
      data.settings.keymap = [{ id: 'kp', code: 'KeyN', label: 'N', ctrl: false, shift: false, alt: false, meta: false, confirm: false, action: { kind: 'pickProgram' } }];
      return { rev: 1, data };
    };
    render(<App link={h.link} />);
    await screen.findByText('Idle');
    await user.click(screen.getByRole('button', { name: 'Fichiers .nc' }));
    await user.upload(screen.getByLabelText('Choisir des fichiers G-code'), [nc('b_2_Contour.nc', op), nc('setup.nc', '(x)\n(***THIS FILE DOES NOT CONTAIN NC CODE***)\n')]);
    await screen.findByText('2 fichiers importés');
    const press = () => act(() => void fireEvent.keyDown(window, { code: 'KeyN', key: 'n' }));
    press();
    const list = await screen.findByRole('listbox', { name: 'Choisir un programme' });
    expect(within(list).getAllByRole('option')[0]).toHaveTextContent('13 lignes');
    act(() => void fireEvent.keyDown(window, { code: 'Enter', key: 'Enter' }));
    expect(await screen.findByTestId('confirm-overlay')).toHaveTextContent('Lancer le programme « b_2_Contour.nc »');
    expect(h.sent.filter((m) => m.t === 'job.start')).toEqual([]);
    press();
    await waitFor(() => expect(h.sent).toContainEqual({ t: 'job.start', name: 'b_2_Contour.nc', gcode: op }));
  });

  describe('grouped program', () => {
    const second = op.replace(/T14/g, 'T3').replace('D=4', 'D=6').replace('X20', 'X33');
    async function grouped() {
      const h = await openNc();
      await h.upload(nc('a.nc', op), nc('b.nc', second));
      await screen.findByText('2 fichiers importés');
      await h.user.click(screen.getByLabelText('Sélectionner b.nc'));
      await h.user.click(screen.getByLabelText('Sélectionner a.nc'));
      return h;
    }

    it('needs two files before a program can be created', async () => {
      const { user } = await openNc().then(async (h) => {
        await h.upload(nc('a.nc', op), nc('b.nc', second));
        await screen.findByText('2 fichiers importés');
        return h;
      });
      await user.click(screen.getByLabelText('Sélectionner a.nc'));
      expect(screen.getByRole('button', { name: 'Créer un programme' })).toBeDisabled();
    });

    it('shows the files in the order they were checked', async () => {
      await grouped();
      expect(screen.getByRole('form', { name: 'Grouper les fichiers' })).toHaveTextContent('2 fichiers : b.nc → a.nc');
    });

    it('creates a program that runs the files in that order, with a pause to change tool', async () => {
      const { user } = await grouped();
      await user.type(screen.getByLabelText('Nom du programme'), 'Porte');
      await user.click(screen.getByRole('button', { name: 'Créer un programme' }));
      const steps = within(await screen.findByRole('region', { name: 'Séquence' })).getAllByRole('button');
      expect(steps.map((b) => b.textContent)).toEqual([
        expect.stringContaining('Départ'),
        expect.stringContaining('b.nc'),
        expect.stringContaining('Changer d’outil : T14 Ø4'),
        expect.stringContaining('a.nc'),
      ]);
      await waitFor(() => expect(screen.getByTestId('gcode')).toHaveTextContent(/X33[\s\S]*M0[\s\S]*X20/));
      expect(screen.getByText('Aucun problème.')).toBeInTheDocument();
    });

    it('sends the files as one job from the machine panel', async () => {
      const { user, sent } = await grouped();
      await user.type(screen.getByLabelText('Nom du programme'), 'Porte');
      await user.click(screen.getByRole('button', { name: 'Créer un programme' }));
      await screen.findByRole('region', { name: 'Séquence' });
      await user.click(screen.getByRole('button', { name: 'Machine' }));
      await user.selectOptions(screen.getByLabelText('Modèle à exécuter'), screen.getByRole('option', { name: /Porte/ }));
      await waitFor(() => expect(screen.getByRole('button', { name: 'Lancer' })).toBeEnabled());
      await user.click(screen.getByRole('button', { name: 'Lancer' }));
      await user.click(screen.getByRole('button', { name: 'Oui' }));
      const start = sent.find((m) => m.t === 'job.start') as { name: string; gcode: string };
      expect(start.name).toBe('Porte');
      expect(start.gcode).toMatch(/X33[\s\S]*X20[\s\S]*M30\n$/);
      expect(start.gcode.match(/M30/g)).toHaveLength(1);
    });

    async function onMachine() {
      const h = await grouped();
      await h.user.type(screen.getByLabelText('Nom du programme'), 'Porte');
      await h.user.click(screen.getByRole('button', { name: 'Créer un programme' }));
      await screen.findByRole('region', { name: 'Séquence' });
      await h.user.click(screen.getByRole('button', { name: 'Machine' }));
      await h.user.selectOptions(screen.getByLabelText('Modèle à exécuter'), screen.getByRole('option', { name: /Porte/ }));
      return { ...h, view: await screen.findByRole('group', { name: 'Fichiers du programme' }) };
    }

    it('previews each file of the program on its own before the run', async () => {
      const { user, view } = await onMachine();
      expect(within(view).getByTestId('section-shown')).toHaveTextContent('Fichier 1/2 · b.nc');
      await user.click(within(view).getByRole('button', { name: '2. a.nc' }));
      expect(within(view).getByTestId('section-shown')).toHaveTextContent('Fichier 2/2 · a.nc');
    });

    it('shows the file being cut and moves to the next one as the job goes on', async () => {
      const { user, sent, emit, view } = await onMachine();
      await waitFor(() => expect(screen.getByRole('button', { name: 'Lancer' })).toBeEnabled());
      await user.click(screen.getByRole('button', { name: 'Lancer' }));
      await user.click(screen.getByRole('button', { name: 'Oui' }));
      const start = sent.find((m) => m.t === 'job.start') as { sections: { name: string; start: number; count: number }[] };
      expect(start.sections.map((s) => s.name)).toEqual(['b.nc', 'a.nc']);
      act(() => emit({ t: 'job', job: { state: 'running', name: 'Porte', acked: start.sections[0]!.start + 1, total: 60 } }));
      expect(within(view).getByRole('button', { name: '1. b.nc · en cours' })).toHaveAttribute('aria-pressed', 'true');
      act(() => emit({ t: 'job', job: { state: 'running', name: 'Porte', acked: start.sections[1]!.start + 1, total: 60 } }));
      expect(within(view).getByRole('button', { name: '2. a.nc · en cours' })).toHaveAttribute('aria-pressed', 'true');
      expect(within(view).getByRole('button', { name: '1. b.nc · fait' })).toBeInTheDocument();
    });

    it('refuses to run once a file of the program is deleted', async () => {
      const { user } = await grouped();
      await user.click(screen.getByRole('button', { name: 'Créer un programme' }));
      await screen.findByRole('region', { name: 'Séquence' });
      await user.click(screen.getByRole('button', { name: 'Fichiers .nc' }));
      await user.click(within(rows()[0]!).getByRole('button', { name: 'Supprimer' }));
      await user.click(screen.getByRole('button', { name: 'Oui' }));
      await user.click(screen.getByRole('button', { name: 'Bibliothèque' }));
      await user.click(screen.getByRole('button', { name: 'Ouvrir Programme groupé' }));
      expect(await screen.findByText(/Fichier « a\.nc » introuvable sur cet appareil/)).toBeInTheDocument();
    });
  });
});
