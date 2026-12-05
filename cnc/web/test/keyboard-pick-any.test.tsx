import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { defaultData, newProject, newTemplate } from '@toolbox/cnc-core';
import { App } from '../src/app/App';
import { fakeLink } from './helpers';

const press = (code: string, key = code) => act(() => void fireEvent.keyDown(window, { code, key }));
const prog = 'G21\nG0 X10 Y0\nM30\n';

async function setup() {
  const h = fakeLink();
  const user = userEvent.setup();
  h.link.loadData = async () => {
    const data = defaultData();
    const project = newProject('Projet A');
    project.templates.push(newTemplate('Gabarit A'));
    data.projects.push(project);
    data.settings.keymap = [
      {
        id: 'kp',
        code: 'KeyN',
        label: 'N',
        ctrl: false,
        shift: false,
        alt: false,
        meta: false,
        confirm: false,
        action: { kind: 'pickAny' },
      },
    ];
    return { rev: 1, data };
  };
  render(<App link={h.link} />);
  await screen.findByText('Idle');
  await user.click(screen.getByRole('button', { name: 'Fichiers .nc' }));
  await user.upload(screen.getByLabelText('Choisir des fichiers G-code'), [new File([prog], 'cadre.nc', { type: 'text/plain' })]);
  await screen.findByText('cadre.nc importé');
  return h;
}

describe('one key for a template or a program', () => {
  it('lists the templates then the programs, saying which is which', async () => {
    await setup();
    press('KeyN', 'n');
    const list = await screen.findByRole('listbox', { name: 'Choisir un modèle ou un programme' });
    const rows = within(list).getAllByRole('option');
    expect(rows[0]).toHaveTextContent('Gabarit A');
    expect(rows[0]).toHaveTextContent('Modèle · Projet A');
    expect(rows.at(-1)).toHaveTextContent('cadre.nc');
    expect(rows.at(-1)).toHaveTextContent('Programme');
    expect(rows.slice(0, -1).every((r) => r.textContent?.includes('Modèle'))).toBe(true);
  });

  it('a picked template goes through the entry and launches', async () => {
    const h = await setup();
    press('KeyN', 'n');
    await screen.findByTestId('picker-overlay');
    press('Enter');
    await screen.findByTestId('entry-overlay');
    press('Enter');
    expect(h.sent).toContainEqual(expect.objectContaining({ t: 'job.start', name: 'Gabarit A' }));
  });

  it('a picked program asks for a confirmation then streams', async () => {
    const h = await setup();
    press('KeyN', 'n');
    await screen.findByTestId('picker-overlay');
    press('ArrowUp');
    press('Enter');
    expect(await screen.findByTestId('confirm-overlay')).toHaveTextContent('Lancer le programme « cadre.nc »');
    expect(h.sent.filter((m) => m.t === 'job.start')).toEqual([]);
    press('KeyN', 'n');
    await waitFor(() => expect(h.sent).toContainEqual({ t: 'job.start', name: 'cadre.nc', gcode: prog }));
  });
});
