import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../src/app/App';
import { createWebLink } from '../src/shared/link';

async function createProjectAndTemplate(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Nom du nouveau projet'), 'Gabarit A');
  await user.click(screen.getByRole('button', { name: 'Nouveau projet' }));
  await user.click(await screen.findByRole('button', { name: 'Nouveau modèle vierge' }));
}

describe('app (web adapter)', () => {
  it('creates a project and a template and opens the editor', async () => {
    const user = userEvent.setup();
    render(<App link={createWebLink()} />);
    await createProjectAndTemplate(user);
    expect(await screen.findByRole('heading', { name: 'Nouveau modèle' })).toBeInTheDocument();
    expect(screen.getByLabelText('Séquence')).toHaveTextContent('Départ');
  });

  it('editing a node field changes the compiled G-code', async () => {
    const user = userEvent.setup();
    render(<App link={createWebLink()} />);
    await createProjectAndTemplate(user);
    await user.click(await screen.findByRole('button', { name: 'Grille de trous' }));
    await user.click(screen.getByRole('button', { name: 'Perçage/Pointage' }));
    const before = screen.getByTestId('gcode').textContent ?? '';
    expect(before).toContain('G1 Z-1');

    const seq = screen.getByLabelText('Séquence');
    await user.click(within(seq).getByRole('button', { name: /Perçage\/Pointage/ }));
    const depth = await screen.findByLabelText('Profondeur');
    await user.clear(depth);
    await user.type(depth, '2.5');
    await waitFor(() => expect(screen.getByTestId('gcode').textContent).toContain('G1 Z-2.5'));
    expect(screen.getByTestId('gcode').textContent).not.toBe(before);
  });

  it('deletes a project after an in-UI confirmation', async () => {
    const user = userEvent.setup();
    render(<App link={createWebLink()} />);
    await user.type(await screen.findByLabelText('Nom du nouveau projet'), 'À supprimer');
    await user.click(screen.getByRole('button', { name: 'Nouveau projet' }));
    await user.click(await screen.findByRole('button', { name: '← Projets' }));
    await user.click(screen.getByRole('button', { name: 'Supprimer' }));
    await user.click(screen.getByRole('button', { name: 'Oui' }));
    expect(screen.queryByText('À supprimer')).not.toBeInTheDocument();
  });
});
