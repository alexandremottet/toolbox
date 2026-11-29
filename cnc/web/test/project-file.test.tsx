import { newProject, newTemplate, exportProjectFile } from '@toolbox/cnc-core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../src/app/App';
import { createWebLink } from '../src/shared/link';

const fileOf = (p: unknown) => new File([typeof p === 'string' ? p : exportProjectFile(p as never)], 'x.cncproj.json', { type: 'application/json' });

describe('project import', () => {
  it('imports, replaces by id, and rejects bad files', async () => {
    const user = userEvent.setup();
    render(<App link={createWebLink()} />);
    const input = await screen.findByLabelText('Fichier projet');

    const p = newProject('Importé');
    p.templates.push(newTemplate('T1'));
    await user.upload(input, fileOf(p));
    expect(await screen.findByText('Projet importé')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ouvrir le projet Importé' })).toBeInTheDocument();

    await user.upload(input, fileOf({ ...p, name: 'Renommé' }));
    expect(await screen.findByText('Projet remplacé')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Ouvrir le projet/ })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Ouvrir le projet Renommé' })).toBeInTheDocument();

    await user.upload(input, fileOf('pas du json'));
    expect(await screen.findByText(/Erreur : Fichier projet invalide/)).toBeInTheDocument();
  });
});
