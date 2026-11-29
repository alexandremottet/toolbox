import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { defaultData, defaultKeymap, newId, newProject, newTemplate, type CncData } from '@toolbox/cnc-core';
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

  it('is ignored while typing in a field', async () => {
    const { link, sent } = setup();
    render(<App link={link} />);
    await screen.findByText('Idle');
    const input = document.createElement('input');
    document.body.append(input);
    act(() => void fireEvent.keyDown(input, { code: 'ArrowRight', key: 'ArrowRight' }));
    expect(sent.filter((m) => m.t !== 'ports')).toEqual([]);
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
    expect(sent.filter((m) => m.t !== 'ports')).toEqual([]);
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
});
