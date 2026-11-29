import { createNode } from '@toolbox/cnc-core';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../src/app/App';
import { fakeLink } from './helpers';

describe('editor sync', () => {
  it('adopts a template changed elsewhere instead of overwriting it', async () => {
    const user = userEvent.setup();
    const { link, emit } = fakeLink();
    render(<App link={link} />);
    await user.type(await screen.findByLabelText('Nom du nouveau projet'), 'P');
    await user.click(screen.getByRole('button', { name: 'Nouveau projet' }));
    await user.click(await screen.findByRole('button', { name: 'Nouveau modèle vierge' }));
    await screen.findByRole('heading', { name: 'Nouveau modèle' });

    let stored = await link.loadData();
    await waitFor(async () => {
      stored = await link.loadData();
      expect(stored.data?.projects[0]?.templates).toHaveLength(1);
    });
    const data = stored.data!;
    const t = data.projects[0]!.templates[0]!;
    const pause = createNode('pause', { x: 300, y: 0 });
    t.graph = { nodes: [...t.graph.nodes, pause], edges: [{ id: 'e1', source: t.graph.nodes[0]!.id, target: pause.id }] };
    const rev = await link.saveData(stored.rev, data);
    emit({ t: 'data', rev });

    await waitFor(() => expect(screen.getByLabelText('Séquence')).toHaveTextContent('Pause'));
    await new Promise((r) => setTimeout(r, 1200));
    expect((await link.loadData()).data!.projects[0]!.templates[0]!.graph.nodes.some((n) => n.type === 'pause')).toBe(true);
  });
});
