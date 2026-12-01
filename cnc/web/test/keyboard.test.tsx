import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { defaultData, defaultKeymap, exampleCornerSpotGraph, gotoWorkCommands, gotoWorkZeroCommands, newId, newProject, newTemplate, type CncData, type KeyBinding } from '@toolbox/cnc-core';
import { App } from '../src/app/App';
import { fakeLink } from './helpers';

const press = (code: string, key = code, init: KeyboardEventInit = {}) => act(() => void fireEvent.keyDown(window, { code, key, ...init }));

function setup(extra = true) {
  const data: CncData = defaultData();
  const project = newProject('Projet A');
  const template = newTemplate('Gabarit A');
  project.templates.push(template);
  data.projects.push(project);
  if (extra) data.settings.keymap = [...defaultKeymap(), { id: newId(), code: 'KeyR', label: 'R', ctrl: false, shift: false, alt: false, meta: false, confirm: true, action: { kind: 'runTemplate', projectId: project.id, templateId: template.id } }];
  const h = fakeLink();
  h.link.loadData = async () => ({ rev: 1, data });
  return h;
}

describe('keyboard shortcuts', () => {
  it('arrow key sends the jog message', async () => {
    const { link, sent } = setup();
    render(<App link={link} />);
    await screen.findByText('Idle');
    press('ArrowRight', 'ArrowRight');
    expect(sent).toContainEqual({ t: 'send', lines: ['$J=G91 G21 X1 F2000'] });
    expect(await screen.findByTestId('hud')).toHaveTextContent('X+ 1 mm');
  });

  it('runs the panel-only machine actions from a key', async () => {
    const { link, sent } = setup(false);
    const k = (code: string, action: KeyBinding['action'], confirm = false): KeyBinding => ({ id: newId(), code, label: code, ctrl: false, shift: false, alt: false, meta: false, confirm, action });
    const data = (await link.loadData!())!;
    data.data!.settings.keymap = [
      k('KeyA', { kind: 'gotoZero', axes: ['x', 'y'] }),
      k('KeyB', { kind: 'goto', to: { x: 10, z: 5 } }, true),
      k('KeyC', { kind: 'setWork', values: { z: 5 } }),
      k('KeyD', { kind: 'jogCancel' }),
    ];
    link.loadData = async () => data;
    render(<App link={link} />);
    await screen.findByText('Idle');
    press('KeyA', 'a');
    expect(sent).toContainEqual({ t: 'send', lines: gotoWorkZeroCommands(['x', 'y'], { keepZ: true }) });
    expect(await screen.findByTestId('hud')).toHaveTextContent('Aller au zéro pièce X Y');
    press('KeyB', 'b');
    expect(await screen.findByTestId('confirm-overlay')).toHaveTextContent('Aller à X10 Z5 (pièce)');
    press('KeyB', 'b');
    expect(sent).toContainEqual({ t: 'send', lines: gotoWorkCommands({ x: 10, z: 5 }, { keepZ: true }) });
    press('KeyC', 'c');
    expect(sent).toContainEqual({ t: 'send', lines: ['G10 L20 P1 Z5'] });
    press('KeyD', 'd');
    expect(sent).toContainEqual({ t: 'realtime', cmd: 'jogCancel' });
  });

  it('picks the axes at the press of the key, starting on the last choice', async () => {
    const { link, sent } = setup(false);
    const data = (await link.loadData!())!;
    data.data!.settings.keymap = [{ id: 'k0', code: 'KeyZ', label: 'Z', ctrl: false, shift: false, alt: false, meta: false, confirm: true, action: { kind: 'gotoZero', axes: 'ask' } }];
    link.loadData = async () => data;
    render(<App link={link} />);
    await screen.findByText('Idle');
    press('KeyZ', 'z');
    const list = await screen.findByRole('listbox', { name: 'Aller au zéro pièce' });
    expect(within(list).getAllByRole('option').map((o) => o.querySelector('span')?.textContent)).toEqual(['X', 'Y', 'Z', 'XY', 'XZ', 'YZ', 'XYZ']);
    for (let k = 0; k < 4; k++) press('ArrowDown', 'ArrowDown');
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent(/^XZ/);
    press('Enter', 'Enter');
    expect(sent).toContainEqual({ t: 'send', lines: gotoWorkZeroCommands(['x', 'z'], { keepZ: true }) });
    expect(screen.queryByTestId('confirm-overlay')).not.toBeInTheDocument();
    press('KeyZ', 'z');
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent(/^XZ/);
    press('Escape', 'Escape');
    expect(screen.queryByTestId('picker-overlay')).not.toBeInTheDocument();
  });

  it('is ignored while typing in a field', async () => {
    const { link, sent } = setup();
    render(<App link={link} />);
    await screen.findByText('Idle');
    const input = document.createElement('input');
    document.body.append(input);
    act(() => void fireEvent.keyDown(input, { code: 'ArrowRight', key: 'ArrowRight' }));
    expect(sent.filter((m) => m.t !== 'ports' && !(m.t === 'send' && m.lines[0] === '$$'))).toEqual([]);
    input.remove();
  });

  it('confirms a template run with a second press and cancels with Escape without stopping', async () => {
    const { link, sent } = setup();
    render(<App link={link} />);
    await screen.findByText('Idle');
    press('KeyR', 'r');
    expect(await screen.findByTestId('confirm-overlay')).toHaveTextContent('Gabarit A');
    expect(sent.filter((m) => m.t === 'job.start')).toEqual([]);
    press('KeyR', 'r');
    expect(sent.filter((m) => m.t === 'job.start')).toHaveLength(1);
    expect(screen.queryByTestId('confirm-overlay')).not.toBeInTheDocument();

    sent.length = 0;
    press('KeyR', 'r');
    await screen.findByTestId('confirm-overlay');
    press('Escape', 'Escape');
    expect(screen.queryByTestId('confirm-overlay')).not.toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('captures a key in settings and adds a binding', async () => {
    const user = userEvent.setup();
    const { link, sent } = setup(false);
    render(<App link={link} />);
    await user.click(await screen.findByRole('button', { name: 'Personnalisation' }));
    await user.click(screen.getByRole('button', { name: 'Ajouter un raccourci' }));
    await user.selectOptions(screen.getByLabelText('Action'), 'unlock');
    await user.click(screen.getByRole('button', { name: 'Assigner une touche' }));
    press('KeyU', 'u');
    expect(sent.filter((m) => m.t !== 'ports' && !(m.t === 'send' && m.lines[0] === '$$'))).toEqual([]);
    expect(screen.getByRole('button', { name: 'Ajouter' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Ajouter' }));
    expect(screen.getByRole('button', { name: /Changer la touche U/ })).toBeInTheDocument();
  });

  it('Escape cancels the capture', async () => {
    const user = userEvent.setup();
    const { link } = setup(false);
    render(<App link={link} />);
    await user.click(await screen.findByRole('button', { name: 'Personnalisation' }));
    await user.click(screen.getByRole('button', { name: 'Ajouter un raccourci' }));
    await user.click(screen.getByRole('button', { name: 'Assigner une touche' }));
    press('Escape', 'Escape');
    expect(screen.getByRole('button', { name: 'Assigner une touche' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ajouter' })).toBeDisabled();
  });

  it('accent colour drives accent, its text contrast and the highlight', async () => {
    const { link } = setup(false);
    render(<App link={link} />);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Personnalisation' }));
    fireEvent.change(screen.getByLabelText('Couleur d’accent'), { target: { value: '#1d4ed8' } });
    const root = screen.getByTestId('app-root').style;
    expect(root.getPropertyValue('--c-hl')).toBe('#1d4ed8');
    expect(root.getPropertyValue('--c-accent')).toBe('#1d4ed8');
    expect(root.getPropertyValue('--c-accent-fg')).toBe('#ffffff');
    fireEvent.change(screen.getByLabelText('Couleur d’accent'), { target: { value: '#facc15' } });
    expect(screen.getByTestId('app-root').style.getPropertyValue('--c-accent-fg')).toBe('#111111');
  });

  it('grid origin wizard: hole X, hole Y, fixture, then sets G54 and moves there', async () => {
    const h = setup(false);
    const data = await h.link.loadData!();
    data.data!.settings.keymap = [...defaultKeymap(), { id: newId(), code: 'KeyG', label: 'G', ctrl: false, shift: false, alt: false, meta: false, confirm: false, action: { kind: 'gridOrigin' } }];
    data.data!.settings.machineHome = { x: -300, y: -200, measured: true };
    h.link.loadData = async () => data;
    render(<App link={h.link} />);
    await screen.findByText('Idle');
    press('KeyG', 'g');
    expect(await screen.findByTestId('grid-overlay')).toBeInTheDocument();
    press('Digit3', '3');
    expect(screen.getByTestId('grid-active')).toHaveTextContent('3');
    press('Enter', 'Enter');
    press('Digit2', '2');
    press('Enter', 'Enter');
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Sans équerre');
    press('ArrowDown', 'ArrowDown');
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Équerre n°6');
    press('Enter', 'Enter');
    expect(h.sent).toContainEqual({ t: 'send', lines: ['G10 L2 P1 X-187.5 Y-137.5', 'G53 G0 X-187.5 Y-137.5'] });
    await waitFor(() => expect(screen.queryByTestId('grid-overlay')).not.toBeInTheDocument());
  });

  it('template picker: list, arrows, Enter, then Enter launches', async () => {
    const h = setup(false);
    const loaded = await h.link.loadData!();
    const lib = newTemplate('Biblio B');
    loaded.data!.library.push(lib);
    h.link.loadData = async () => loaded;
    render(<App link={h.link} />);
    await screen.findByText('Idle');
    press('KeyT', 't');
    expect(await screen.findByTestId('picker-overlay')).toBeInTheDocument();
    expect(screen.getAllByRole('option').at(-1)).toHaveTextContent('Biblio B');
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Gabarit A');
    press('ArrowUp', 'ArrowUp');
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Biblio B');
    press('ArrowDown', 'ArrowDown');
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Gabarit A');
    press('Enter', 'Enter');
    expect(screen.queryByTestId('picker-overlay')).not.toBeInTheDocument();
    expect(await screen.findByTestId('entry-overlay')).toHaveTextContent('Gabarit A');
    expect(h.sent.filter((m) => m.t === 'job.start')).toEqual([]);
    press('Enter', 'Enter');
    expect(h.sent.filter((m) => m.t === 'job.start')).toMatchObject([{ name: 'Gabarit A' }]);
  });

  it('step-by-step project: picks the project, runs one block per Enter, waits between blocks', async () => {
    const h = setup(false);
    const loaded = await h.link.loadData!();
    loaded.data!.projects[0]!.templates[0]!.graph = exampleCornerSpotGraph();
    h.link.loadData = async () => loaded;
    render(<App link={h.link} />);
    await screen.findByText('Idle');
    press('KeyP', 'p');
    expect(await screen.findByTestId('picker-overlay')).toHaveTextContent('Projet A');
    press('Enter', 'Enter');
    expect(await screen.findByTestId('entry-overlay')).toHaveTextContent('pas à pas');
    press('Enter', 'Enter');
    expect(await screen.findByTestId('step-title')).toHaveTextContent('Bloc 1/6 · Départ');
    const jobs = () => h.sent.filter((m) => m.t === 'job.start') as { name: string; gcode: string }[];
    const finish = (name: string) => act(() => h.emit({ t: 'job', job: { state: 'done', name, acked: 1, total: 1 } }));

    press('Enter', 'Enter');
    expect(jobs()).toHaveLength(1);
    expect(jobs()[0]!.gcode).toMatch(/G21[\s\S]*G4 P0\n$/);
    press('Enter', 'Enter');
    expect(jobs()).toHaveLength(1);
    finish(jobs()[0]!.name);
    expect(screen.getByTestId('step-title')).toHaveTextContent('Bloc 2/6 · Broche');
    expect(screen.getByTestId('step-gcode')).toHaveTextContent('M3 S10000');
    expect(jobs()).toHaveLength(1);

    press('Enter', 'Enter');
    finish(jobs()[1]!.name);
    expect(screen.getByTestId('step-title')).toHaveTextContent('Grille de trous');
    press('Enter', 'Enter');
    expect(jobs()).toHaveLength(2);
    expect(screen.getByTestId('step-title')).toHaveTextContent('Perçage');

    h.sent.length = 0;
    press('Escape', 'Escape');
    expect(h.sent).toContainEqual({ t: 'send', lines: ['M5'] });
    expect(screen.queryByTestId('step-overlay')).not.toBeInTheDocument();
  });
});
