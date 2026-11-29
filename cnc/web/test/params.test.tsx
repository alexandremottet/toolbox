import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { createNode, defaultData, defaultKeymap, newId, newTemplate, type CncData, type Template } from '@toolbox/cnc-core';
import { App } from '../src/app/App';
import { createWebLink } from '../src/shared/link';
import { fakeLink } from './helpers';

const press = (key: string, init: KeyboardEventInit = {}) => act(() => void fireEvent.keyDown(window, { code: key.length === 1 ? `Key${key.toUpperCase()}` : key, key, ...init }));

function libTemplate(): Template {
  const t = newTemplate('Pointer');
  const start = t.graph.nodes[0]!;
  const grid = createNode('holeGrid', { x: 260, y: 0 }, { x0: 'dx*pitchX', y0: 'dy*pitchY', countX: 1, countY: 1 });
  const drill = createNode('drill', { x: 520, y: 0 });
  t.graph = {
    nodes: [start, grid, drill],
    edges: [
      { id: newId(), source: start.id, target: grid.id },
      { id: newId(), source: grid.id, target: drill.id },
    ],
  };
  t.params = [
    { key: 'dx', label: 'Décalage X', default: 0, min: 0, max: 20 },
    { key: 'dy', label: 'Décalage Y', default: 0 },
  ];
  return t;
}

function setup(withBinding = true) {
  const data: CncData = defaultData();
  const tpl = libTemplate();
  data.library = [tpl];
  if (withBinding)
    data.settings.keymap = [
      ...defaultKeymap(),
      { id: newId(), code: 'KeyK', label: 'k', ctrl: false, shift: false, alt: false, meta: false, confirm: false, action: { kind: 'runTemplate', projectId: null, templateId: tpl.id } },
    ];
  const h = fakeLink();
  h.link.loadData = async () => ({ rev: 1, data });
  return { ...h, tpl };
}

describe('library template with params', () => {
  it('keyboard: type values then launch with them', async () => {
    const { link, sent } = setup();
    render(<App link={link} />);
    await screen.findByText('Idle');
    press('k');
    const overlay = await screen.findByTestId('entry-overlay');
    expect(overlay).toHaveTextContent('Lancer « Pointer » — Bibliothèque');
    press('3');
    expect(screen.getByTestId('entry-active')).toHaveTextContent('3');
    press('Enter');
    press('5');
    press('Enter');
    expect(overlay).toHaveTextContent('lignes de G-code');
    expect(sent.filter((m) => m.t === 'job.start')).toEqual([]);
    press('Enter');
    const start = sent.find((m) => m.t === 'job.start');
    expect(start).toMatchObject({ t: 'job.start', name: 'Pointer' });
    expect((start as { gcode: string }).gcode).toContain('X150');
    expect((start as { gcode: string }).gcode).toContain('Y250');
    expect(screen.queryByTestId('entry-overlay')).not.toBeInTheDocument();
  });

  it('accepts only digits: comma, dot and dash leave the buffer unchanged', async () => {
    const { link } = setup();
    render(<App link={link} />);
    await screen.findByText('Idle');
    press('k');
    await screen.findByTestId('entry-overlay');
    press('1');
    press(',', { code: 'Comma' });
    press('.', { code: 'Period' });
    press('-', { code: 'Minus' });
    press('-', { code: 'NumpadSubtract' });
    press('2', { code: 'Numpad2' });
    expect(screen.getByTestId('entry-active')).toHaveTextContent('12');
    expect(screen.getByTestId('entry-active')).not.toHaveTextContent(/[,.-]/);
  });

  it('refuses out-of-range values and keeps the shown value on empty Enter', async () => {
    const { link, sent } = setup();
    render(<App link={link} />);
    await screen.findByText('Idle');
    press('k');
    await screen.findByTestId('entry-overlay');
    press('9');
    press('9');
    press('Enter');
    expect(screen.getByRole('alert')).toHaveTextContent('Hors plage');
    press('Backspace');
    press('Backspace');
    press('Enter');
    press('Enter');
    press('Enter');
    expect(sent.find((m) => m.t === 'job.start')).toBeDefined();
  });

  it('arrow keys during entry do not jog and Escape cancels without stopping', async () => {
    const { link, sent } = setup();
    render(<App link={link} />);
    await screen.findByText('Idle');
    press('k');
    await screen.findByTestId('entry-overlay');
    sent.length = 0;
    press('ArrowRight');
    press('ArrowLeft');
    press('ArrowDown');
    press('Escape');
    expect(screen.queryByTestId('entry-overlay')).not.toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('machine panel runs a library template with param inputs', async () => {
    const user = userEvent.setup();
    const { link, sent } = setup(false);
    render(<App link={link} />);
    await user.click(await screen.findByRole('button', { name: 'Machine' }));
    const select = await screen.findByLabelText('Modèle à exécuter');
    expect(within(select).getByRole('group', { name: 'Bibliothèque' })).toBeInTheDocument();
    const dx = await screen.findByLabelText('Décalage X');
    await screen.findByText('Idle');
    fireEvent.change(dx, { target: { value: '3' } });
    expect(screen.getByText(/lignes de G-code/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lancer' }));
    await user.click(screen.getByRole('button', { name: 'Oui' }));
    const start = sent.find((m) => m.t === 'job.start') as { gcode: string };
    expect(start.gcode).toContain('X150');
  });

  it('keymap settings can bind a library template', async () => {
    const user = userEvent.setup();
    const { link } = setup(false);
    render(<App link={link} />);
    await user.click(await screen.findByRole('button', { name: 'Personnalisation' }));
    await user.click(screen.getByRole('button', { name: 'Ajouter un raccourci' }));
    await user.selectOptions(screen.getByLabelText('Action'), 'runTemplate');
    await user.selectOptions(screen.getByLabelText('Projet'), 'Bibliothèque');
    expect(screen.getByLabelText('Modèle')).toHaveDisplayValue('Pointer');
    await user.click(screen.getByRole('button', { name: 'Assigner une touche' }));
    press('q');
    await user.click(screen.getByRole('button', { name: 'Ajouter' }));
    expect(screen.getByText(/« Pointer » — Bibliothèque/)).toBeInTheDocument();
  });
});

describe('editor params and formulas', () => {
  it('adds a param, resolves a formula and reports an invalid one', async () => {
    const user = userEvent.setup();
    render(<App link={createWebLink()} />);
    await user.type(await screen.findByLabelText('Nom du nouveau projet'), 'P');
    await user.click(screen.getByRole('button', { name: 'Nouveau projet' }));
    await user.click(await screen.findByRole('button', { name: 'Nouveau modèle vierge' }));
    await screen.findByRole('heading', { name: 'Nouveau modèle' });
    await user.click(screen.getByRole('button', { name: 'Ajouter un paramètre' }));
    fireEvent.change(screen.getByLabelText('Clé p1'), { target: { value: 'dx' } });
    fireEvent.change(screen.getByLabelText('Défaut dx'), { target: { value: '5' } });
    await user.click(screen.getByRole('button', { name: 'Grille de trous' }));
    const x0 = await screen.findByLabelText('X départ');
    fireEvent.change(x0, { target: { value: 'dx*10' } });
    expect(await screen.findByTestId('formula-note')).toHaveTextContent('= 50');
    fireEvent.change(x0, { target: { value: 'dx*' } });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    fireEvent.change(x0, { target: { value: '12,5' } });
    expect(screen.queryByTestId('formula-note')).not.toBeInTheDocument();
  });
});
