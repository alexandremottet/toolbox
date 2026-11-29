import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../src/app/App';
import { createWebLink } from '../src/shared/link';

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
});
