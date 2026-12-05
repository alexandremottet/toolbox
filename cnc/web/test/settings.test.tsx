import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../src/app/App';
import { createWebLink } from '../src/shared/link';
import { fakeLink } from './helpers';

describe('settings', () => {
  it('adds, renames and deletes a fixture', async () => {
    const user = userEvent.setup();
    render(<App link={createWebLink()} />);
    await user.click(await screen.findByRole('button', { name: 'Réglages' }));
    expect(screen.getByDisplayValue('Équerre n°6')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ajouter une équerre' }));
    const name = screen.getByDisplayValue('Nouvelle équerre');
    await user.clear(name);
    await user.type(name, 'Butée');
    expect(screen.getByDisplayValue('Butée')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Supprimer Butée' }));
    expect(screen.queryByDisplayValue('Butée')).not.toBeInTheDocument();
    expect(screen.getByDisplayValue('Équerre n°6')).toBeInTheDocument();
  });

  it('shows the new homing seek speed read back from the machine', async () => {
    const user = userEvent.setup();
    const { link, sent, emit } = fakeLink();
    render(<App link={link} />);
    await user.click(await screen.findByRole('button', { name: 'Réglages' }));
    act(() => {
      emit({ t: 'line', dir: 'rx', text: '$24=100' });
      emit({ t: 'line', dir: 'rx', text: '$25=1000' });
    });
    const seek = await screen.findByRole('textbox', { name: 'Recherche (rapide)' });
    expect(seek).toHaveValue('1000');
    await user.clear(seek);
    await user.type(seek, '1500');
    await user.click(screen.getByRole('button', { name: 'Enregistrer dans la machine' }));
    expect(sent).toContainEqual({ t: 'send', lines: ['$25=1500', '$24=100', '$$'] });
    act(() => {
      emit({ t: 'line', dir: 'rx', text: '$24=100' });
      emit({ t: 'line', dir: 'rx', text: '$25=1200' });
    });
    expect(await screen.findByRole('textbox', { name: 'Recherche (rapide)' })).toHaveValue('1200');
  });

  it('refuses an approach speed above the search speed', async () => {
    const user = userEvent.setup();
    const { link, sent, emit } = fakeLink();
    render(<App link={link} />);
    await user.click(await screen.findByRole('button', { name: 'Réglages' }));
    act(() => {
      emit({ t: 'line', dir: 'rx', text: '$24=100' });
      emit({ t: 'line', dir: 'rx', text: '$25=1000' });
    });
    const slow = await screen.findByRole('textbox', { name: 'Approche (lente)' });
    await user.clear(slow);
    await user.type(slow, '2000');
    expect(screen.getByText(/ne peut pas dépasser/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enregistrer dans la machine' })).toBeDisabled();
    expect(sent.some((m) => m.t === 'send' && m.lines.includes('$24=2000'))).toBe(false);
  });
});
