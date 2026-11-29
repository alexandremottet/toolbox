import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { parseProjectFile } from '@toolbox/cnc-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app/App';
import { PREP_KEY, createPrepStore, type PrepData } from '../src/shared/data';
import * as dl from '../src/shared/ui/download';
import { memoryKv, seededStore } from './helpers';

vi.mock('../src/shared/ui/download', async (orig) => ({ ...(await orig<typeof dl>()), downloadBytes: vi.fn(), downloadText: vi.fn() }));

beforeEach(() => vi.clearAllMocks());

const saved = (kv: ReturnType<typeof memoryKv>) => (kv.map.get(PREP_KEY) as PrepData).projects[0]!;

async function setField(user: ReturnType<typeof userEvent.setup>, label: string, v: string) {
  const f = screen.getByLabelText(label);
  await user.clear(f);
  await user.type(f, v);
}

describe('fixing propositions', () => {
  it('fill shows the bound and the propositions; C has no screw and no pointing, B points its screws', async () => {
    const user = userEvent.setup();
    const kv = memoryKv();
    render(<App store={createPrepStore(kv)} />);
    await user.type(await screen.findByLabelText('Nom du nouveau projet'), 'Props');
    await user.click(screen.getByRole('button', { name: 'Nouveau projet' }));
    await user.click(await screen.findByRole('button', { name: 'Ajouter le rectangle' }));
    await user.click(screen.getByRole('button', { name: '2 Agencement' }));
    await user.click(screen.getByRole('button', { name: 'Brut donné → max de pièces' }));
    await setField(user, 'Brut donné largeur (X)', '400');
    await setField(user, 'Brut donné hauteur (Y)', '250');
    await user.click(screen.getByRole('button', { name: 'Remplir ce brut' }));
    await screen.findByTestId('fill-count', {}, { timeout: 30000 });
    expect(screen.getByTestId('fill-bound')).toHaveTextContent(/max théorique ≤ \d+/);
    const list = screen.getByLabelText('Propositions');
    const a = within(list).getByRole('button', { name: /Grille, vis complètes/ });
    expect(a).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(saved(kv).fixing.variantId).toBe('A'), { timeout: 2000 });

    const c = within(list).getByRole('button', { name: /Sans vis, patron \+ sauterelles/ });
    expect(c).toHaveTextContent(/0 vis \+ 2 sauterelles/);
    await user.click(c);
    expect(c).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('count-screws')).toHaveTextContent('0');
    expect(screen.getByTestId('no-violation')).toBeInTheDocument();
    await waitFor(() => expect(saved(kv).fixing.kind).toBe('none'), { timeout: 2000 });
    await user.click(screen.getByRole('button', { name: '5 Pointage' }));
    expect(screen.getByTestId('no-pointing')).toHaveTextContent('Aucun pointage : pas de vis.');
    await user.click(screen.getByRole('button', { name: '4 Patron' }));
    expect(screen.getAllByTestId('gauge-piece').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: '2 Agencement' }));
    const b = within(screen.getByLabelText('Propositions')).queryAllByRole('button', { name: /peu de vis/ });
    if (b.length) {
      await user.click(b[0]!);
      await waitFor(() => expect(saved(kv).fixing.kind).toBe('few'), { timeout: 2000 });
      expect(screen.getByTestId('no-violation')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: '5 Pointage' }));
      expect(screen.getByRole('button', { name: 'Générer le programme de pointage' })).toBeEnabled();
    }
  }, 60000);

  it('quantity mode lists propositions too, full rules by default', async () => {
    const user = userEvent.setup();
    render(<App store={createPrepStore(memoryKv())} />);
    await user.type(await screen.findByLabelText('Nom du nouveau projet'), 'Q');
    await user.click(screen.getByRole('button', { name: 'Nouveau projet' }));
    await user.click(await screen.findByRole('button', { name: 'Ajouter le rectangle' }));
    await user.click(screen.getByRole('button', { name: '2 Agencement' }));
    await user.click(screen.getByRole('button', { name: 'Agencer auto' }));
    const list = await screen.findByLabelText('Propositions', {}, { timeout: 30000 });
    expect(within(list).getByRole('button', { name: /Grille, vis complètes/ })).toHaveAttribute('aria-pressed', 'true');
    expect(within(list).getByRole('button', { name: /Sans vis/ })).toBeInTheDocument();
  }, 60000);
});

describe('manual mode', () => {
  it('free placement: stock typed, holes toggled, warnings live, export works', async () => {
    const user = userEvent.setup();
    const { store, kv } = seededStore();
    render(<App store={store} />);
    await user.click(await screen.findByRole('button', { name: 'Ouvrir Test prépa' }));
    await user.click(screen.getByRole('button', { name: '2 Agencement' }));
    const before = Number(screen.getByTestId('count-screws').textContent);
    await user.click(screen.getByRole('button', { name: 'Libre' }));
    expect(screen.queryByRole('button', { name: 'Agencer auto' })).toBeNull();
    // Current screws kept as a starting point.
    expect(Number(screen.getByTestId('count-screws').textContent)).toBe(before);
    await waitFor(() => expect(saved(kv).layoutMode).toBe('manual'), { timeout: 2000 });
    expect(saved(kv).manualScrews).toHaveLength(before);
    expect(screen.getByTestId('no-violation')).toHaveTextContent('Aucune alerte.');

    // A screw in the part: warning + red, removed again: gone.
    await user.click(screen.getByRole('button', { name: 'Trou 1,0' }));
    expect(Number(screen.getByTestId('count-screws').textContent)).toBe(before + 1);
    const alerts = () => within(screen.getByLabelText('Violations'));
    expect(alerts().getByText(/Vis \(50, 0\)/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Vis 1,0' })).toHaveAttribute('data-bad', 'true');
    await user.click(screen.getByRole('button', { name: 'Vis 1,0' }));
    expect(screen.getByTestId('no-violation')).toBeInTheDocument();

    // Overlapping copy (blocking off): gap warning, both parts red.
    await user.click(screen.getByLabelText('Bloquer le chevauchement'));
    await user.click(screen.getByRole('button', { name: 'Pièce Plaque' }));
    await user.click(screen.getByRole('button', { name: 'Dupliquer' }));
    expect(alerts().getByText(/Pièces 1 et 2/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Pièce Plaque' }).every((e) => e.getAttribute('data-bad') === 'true')).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Supprimer' }));
    expect(screen.getByTestId('no-violation')).toBeInTheDocument();

    // Stock too small: parts outside, then back.
    await setField(user, 'Brut libre largeur (X)', '100');
    expect(alerts().getByText(/dépassent du brut/)).toBeInTheDocument();
    await setField(user, 'Brut libre largeur (X)', '220');
    expect(screen.getByTestId('no-violation')).toBeInTheDocument();
    await waitFor(() => expect(saved(kv).stockRect?.w).toBe(220), { timeout: 2000 });

    // Every screw off: rules warn, pointing says none.
    await user.click(screen.getByRole('button', { name: 'Retirer toutes les vis' }));
    expect(alerts().getByText(/0 vis, minimum 4/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '5 Pointage' }));
    expect(screen.getByTestId('no-pointing')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '2 Agencement' }));
    await user.click(screen.getByRole('button', { name: 'Trou -1,-1' }));
    await user.click(screen.getByRole('button', { name: 'Trou 3,2' }));
    await user.click(screen.getByRole('button', { name: '5 Pointage' }));
    await user.click(screen.getByRole('button', { name: 'Générer le programme de pointage' }));
    expect(screen.getByText(/2 vis à percer/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '4 Patron' }));
    expect(screen.getAllByTestId('gauge-piece').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: '6 Programmes' }));
    await user.click(screen.getByRole('button', { name: 'Exporter vers CNC' }));
    const [, text] = vi.mocked(dl.downloadText).mock.calls[0]!;
    expect(parseProjectFile(text as string).templates).toHaveLength(1);
  }, 60000);
});

describe('stock drag', () => {
  const drag = (dxPx: number, dyPx: number, shiftKey = false) => {
    const h = screen.getByRole('button', { name: 'Brut (glisser le bord pour déplacer)' });
    const svg = screen.getByRole('img', { name: 'Plan de la prépa' });
    fireEvent.pointerDown(h, { clientX: 100, clientY: 100 });
    fireEvent.pointerMove(svg, { clientX: 100 + dxPx, clientY: 100 + dyPx });
    fireEvent.pointerUp(svg, { clientX: 100 + dxPx, clientY: 100 + dyPx, shiftKey });
  };
  const num = (label: string) => Number((screen.getByLabelText(label) as HTMLInputElement).value);

  it('Libre: dragging moves the stock only, fields and warnings follow, magnet snaps', async () => {
    const user = userEvent.setup();
    const { store, kv } = seededStore();
    render(<App store={store} />);
    await user.click(await screen.findByRole('button', { name: 'Ouvrir Test prépa' }));
    await user.click(screen.getByRole('button', { name: '2 Agencement' }));
    await user.click(screen.getByRole('button', { name: 'Libre' }));
    const x0 = num('Brut libre X');
    drag(250, -120);
    const x1 = num('Brut libre X');
    expect(x1).toBeGreaterThan(x0 + 50);
    expect(num('Brut libre Y')).toBeGreaterThan(-60);
    expect((x1 * 2) % 1).toBe(0);
    // Parts did not move, so they now leave the stock.
    expect(within(screen.getByLabelText('Violations')).getByText(/dépassent du brut/)).toBeInTheDocument();
    await waitFor(() => expect(saved(kv).instances[0]).toMatchObject({ x: 0, y: 0 }), { timeout: 2000 });
    await user.click(screen.getByRole('button', { name: 'Aimanter à la grille' }));
    drag(-33, 17);
    expect(Math.abs(num('Brut libre X') % 25)).toBe(0);
    expect(Math.abs(num('Brut libre Y') % 25)).toBe(0);
  });

  it('grid quantity mode: drag forces the stock there and screws are recomputed', async () => {
    const user = userEvent.setup();
    const { store } = seededStore();
    render(<App store={store} />);
    await user.click(await screen.findByRole('button', { name: 'Ouvrir Test prépa' }));
    await user.click(screen.getByRole('button', { name: '3 Brut' }));
    const before = num('Brut X');
    const screws = Number(screen.getByTestId('count-screws').textContent);
    drag(400, 0, true);
    expect(num('Brut X')).not.toBe(before);
    expect(Math.abs(num('Brut X') % 25)).toBe(0);
    expect(Number(screen.getByTestId('count-screws').textContent)).not.toBe(screws);
    expect(screen.getByLabelText('Violations')).toBeInTheDocument();
  });
});
