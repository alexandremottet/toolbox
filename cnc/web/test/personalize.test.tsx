import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { defaultKeymap, defaultPalette } from '@toolbox/cnc-core';
import { App } from '../src/app/App';
import { KEYS } from '../src/features/personalize/layout';
import { createWebLink } from '../src/shared/link';
import { fakeLink } from './helpers';

const press = (code: string, key = code) => act(() => void fireEvent.keyDown(window, { code, key }));

async function open(link = createWebLink()) {
  const user = userEvent.setup();
  render(<App link={link} />);
  await user.click(await screen.findByRole('button', { name: 'Personnalisation' }));
  return user;
}

describe('layout data', () => {
  it('has unique codes and covers the default keymap', () => {
    const codes = KEYS.flatMap((k) => (k.code ? [k.code] : []));
    expect(new Set(codes).size).toBe(codes.length);
    for (const b of defaultKeymap()) expect(codes).toContain(b.code);
  });
});

describe('Personnalisation', () => {
  it('draws the keyboard and shows bound keys', async () => {
    await open();
    expect(screen.getByRole('group', { name: /Clavier Apple A1243/ })).toBeInTheDocument();
    expect(within(screen.getByTestId('key-ArrowLeft')).getByText('X−')).toBeInTheDocument();
    expect(screen.getByTestId('key-KeyK')).not.toHaveAttribute('data-bound');
  });

  it('edits an action from the shortcut table', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Modifier l’action de Espace' }));
    await user.selectOptions(screen.getByLabelText('Action'), 'probe');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(screen.getByRole('button', { name: 'Modifier l’action de Espace' })).toHaveTextContent('Palpage Z');
  });

  it('edits the action of a bound key', async () => {
    const user = await open();
    await user.click(screen.getByTestId('key-ArrowLeft'));
    await user.click(screen.getByRole('button', { name: 'Modifier ←' }));
    expect(screen.getByLabelText('Action')).toHaveValue('jog');
    expect(screen.getByLabelText('Sens')).toHaveValue('-1');
    await user.selectOptions(screen.getByLabelText('Action'), 'gridOrigin');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(within(screen.getByTestId('key-ArrowLeft')).getByText('0 grille')).toBeInTheDocument();
    expect(screen.getAllByText('Origine depuis la grille').length).toBeGreaterThan(0);
  });

  it('moves a key action by drag and drop, and with the move button', async () => {
    const user = await open();
    const store = new Map<string, string>();
    const dt = { setData: (t: string, v: string) => store.set(t, v), getData: (t: string) => store.get(t) ?? '', get types() { return [...store.keys()]; }, effectAllowed: '', dropEffect: '' };
    fireEvent.dragStart(screen.getByTestId('key-ArrowLeft'), { dataTransfer: dt });
    fireEvent.dragOver(screen.getByTestId('key-KeyK'), { dataTransfer: dt });
    fireEvent.drop(screen.getByTestId('key-KeyK'), { dataTransfer: dt });
    expect(within(screen.getByTestId('key-KeyK')).getByText('X−')).toBeInTheDocument();
    expect(screen.getByTestId('key-ArrowLeft')).not.toHaveAttribute('data-bound');

    await user.click(screen.getByRole('button', { name: 'Déplacer vers une autre touche…' }));
    await user.click(screen.getByTestId('key-KeyO'));
    expect(within(screen.getByTestId('key-KeyO')).getByText('X−')).toBeInTheDocument();
    expect(screen.getByTestId('key-KeyK')).not.toHaveAttribute('data-bound');
  });

  it('adds a binding from a key and recolours it', async () => {
    const user = await open();
    await user.click(screen.getByTestId('key-KeyK'));
    expect(screen.getByRole('heading', { name: 'Touche K (KeyK)' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ajouter une action sur cette touche' }));
    await user.selectOptions(screen.getByLabelText('Action'), 'unlock');
    await user.click(screen.getByRole('button', { name: 'Ajouter' }));
    expect(within(screen.getByTestId('key-KeyK')).getByText('$X')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Couleur personnalisée'), { target: { value: '#112233' } });
    expect(screen.getByTestId('key-KeyK')).toHaveAttribute('data-color', '#112233');
    await user.click(screen.getByRole('button', { name: /^Auto/ }));
    expect(screen.getByTestId('key-KeyK')).not.toHaveAttribute('data-color', '#112233');
  });

  it('identify mode selects the pressed key without jogging', async () => {
    const { link, sent } = fakeLink();
    const user = await open(link);
    await screen.findByText('Idle');
    await user.click(screen.getByRole('button', { name: 'Identifier les touches' }));
    sent.length = 0;
    press('ArrowRight', 'ArrowRight');
    expect(sent.filter((m) => m.t !== 'ports')).toEqual([]);
    expect(screen.getByTestId('key-ArrowRight')).toHaveAttribute('data-selected', 'true');
    expect(screen.getByRole('heading', { name: 'Touche → (ArrowRight)' })).toBeInTheDocument();
  });

  it('prints one sticker per bound key at the configured size', async () => {
    await open();
    const preview = screen.getByTestId('sticker-preview');
    const stickers = within(preview).getAllByTestId('sticker');
    expect(stickers).toHaveLength(defaultKeymap().length);
    for (const s of stickers) {
      expect(s.style.width).toBe('10mm');
      expect(s.style.height).toBe(/^(Escape|F\d+)$/.test(s.dataset.code!) ? '7.5mm' : '10mm');
    }
    fireEvent.click(screen.getByLabelText('Inclure les touches sans action'));
    expect(within(preview).getAllByTestId('sticker').length).toBeGreaterThan(defaultKeymap().length);
  });
});

describe('Palette', () => {
  const zColor = defaultPalette().find((p) => p.id === 'z')!.color;
  const fillOf = (code: string) => screen.getByTestId(`key-${code}`).getAttribute('data-color');

  it('auto colour follows the action and the swatch', async () => {
    await open();
    expect(fillOf('PageUp')).toBe(zColor);
    fireEvent.change(screen.getByLabelText('Couleur Jog Z'), { target: { value: '#123456' } });
    expect(fillOf('PageUp')).toBe('#123456');
    expect(fillOf('PageDown')).toBe('#123456');
    expect(within(screen.getByTestId('legend')).getByText('Jog Z')).toBeInTheDocument();
    expect(within(screen.getByTestId('sticker-preview')).getByTestId('legend-print')).toBeInTheDocument();
  });

  it('picks a swatch, custom colour then Auto', async () => {
    const user = await open();
    await user.click(screen.getByTestId('key-KeyK'));
    await user.click(screen.getByRole('button', { name: 'Ajouter une action sur cette touche' }));
    await user.selectOptions(screen.getByLabelText('Action'), 'unlock');
    await user.click(screen.getByRole('button', { name: 'Ajouter' }));
    const safety = defaultPalette().find((p) => p.id === 'safety')!;
    const machine = defaultPalette().find((p) => p.id === 'machine')!;
    expect(fillOf('KeyK')).toBe(machine.color);
    const chooser = screen.getByRole('group', { name: 'Couleur de la touche' });
    await user.click(within(chooser).getByRole('button', { name: 'Sécurité' }));
    expect(fillOf('KeyK')).toBe(safety.color);
    expect(screen.getByText('Couleur : Sécurité (choisie)')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Couleur personnalisée'), { target: { value: '#112233' } });
    expect(fillOf('KeyK')).toBe('#112233');
    expect(screen.getByText('Couleur : personnalisée')).toBeInTheDocument();
    await user.click(within(chooser).getByRole('button', { name: /^Auto/ }));
    expect(fillOf('KeyK')).toBe(machine.color);
    expect(screen.getByText('Couleur : Machine (auto)')).toBeInTheDocument();
  });

  it('deleting a swatch drops its links after confirmation', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Supprimer la couleur Jog Z' }));
    await user.click(screen.getByRole('button', { name: 'Oui' }));
    expect(screen.queryByTestId('swatch-z')).toBeNull();
    expect(fillOf('PageUp')).toBe('#9db4c8');
    await user.click(screen.getByRole('button', { name: 'Palette par défaut' }));
    await user.click(screen.getByRole('button', { name: 'Oui' }));
    expect(fillOf('PageUp')).toBe(zColor);
  });
});
