import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../src/app/App';
import { createWebLink } from '../src/shared/link';

describe('selection highlight', () => {
  it('marks the G-code lines and preview of the selected sequence item', async () => {
    const user = userEvent.setup();
    render(<App link={createWebLink()} />);
    await user.type(await screen.findByLabelText('Nom du nouveau projet'), 'P');
    await user.click(screen.getByRole('button', { name: 'Nouveau projet' }));
    await user.click(await screen.findByRole('button', { name: 'Nouveau modèle vierge' }));
    await user.click(await screen.findByRole('button', { name: 'Grille de trous' }));
    await user.click(screen.getByRole('button', { name: 'Perçage/Pointage' }));

    const seq = screen.getByLabelText('Séquence');
    await user.click(within(seq).getByRole('button', { name: /Départ/ }));
    const gcode = screen.getByTestId('gcode');
    expect([...gcode.querySelectorAll('[data-active="true"]')].map((e) => e.textContent ?? '').join(' ')).toContain('G21');

    await user.click(within(seq).getByRole('button', { name: /Perçage\/Pointage/ }));
    await waitFor(() => {
      const active = [...gcode.querySelectorAll('[data-active="true"]')].map((e) => e.textContent ?? '');
      expect(active.length).toBeGreaterThan(0);
      expect(active.some((l) => l.includes('G1 Z-1'))).toBe(true);
      expect(active.some((l) => l.includes('M3'))).toBe(false);
    });
    const svg = screen.getByRole('img', { name: 'Aperçu des déplacements' });
    expect(svg.querySelectorAll('[data-move][data-active="true"]').length).toBeGreaterThan(0);
    expect(svg.querySelectorAll('[data-point]').length).toBeGreaterThan(0);

    await user.click(within(seq).getByRole('button', { name: /Grille de trous/ }));
    await waitFor(() => expect(svg.querySelectorAll('[data-point]').length).toBeGreaterThan(0));
    expect(gcode.querySelectorAll('[data-active="true"]').length).toBe(0);
  });
});
