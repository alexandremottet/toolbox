import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { KeyAction } from '@toolbox/cnc-core';
import { App } from '../src/app/App';
import { ActionIcon, ICON_GALLERY } from '../src/features/personalize/icons';
import { createWebLink } from '../src/shared/link';

async function open() {
  const user = userEvent.setup();
  render(<App link={createWebLink()} />);
  await user.click(await screen.findByRole('button', { name: 'Personnalisation' }));
  return user;
}

describe('ActionIcon', () => {
  it('renders an svg without text for every action', () => {
    const actions: KeyAction[] = [...ICON_GALLERY.map((g) => g.action), { kind: 'zero', axes: ['z'] }];
    for (const action of actions) {
      const { container, unmount } = render(<ActionIcon action={action} />);
      expect(container.querySelector('svg')).not.toBeNull();
      expect(container.querySelectorAll('text')).toHaveLength(0);
      unmount();
    }
    expect(ICON_GALLERY.filter((g) => g.action.kind === 'jog')).toHaveLength(6);
  });
});

describe('key faces', () => {
  it('global display and per-key override', async () => {
    const user = await open();
    const key = () => screen.getByTestId('key-ArrowLeft');
    expect(key().querySelector('svg')).not.toBeNull();
    expect(within(key()).getByText('X−')).toBeInTheDocument();
    await user.click(within(screen.getByRole('group', { name: 'Affichage des touches' })).getByRole('button', { name: 'Icône' }));
    expect(key().querySelector('svg')).not.toBeNull();
    expect(within(key()).queryByText('X−')).toBeNull();
    await user.click(within(screen.getByRole('group', { name: 'Affichage des touches' })).getByRole('button', { name: 'Texte' }));
    expect(key().querySelector('svg')).toBeNull();
    expect(within(key()).getByText('X−')).toBeInTheDocument();
    await user.click(key());
    await user.click(within(screen.getByRole('group', { name: 'Affichage de la touche' })).getByRole('button', { name: 'Icône' }));
    expect(key().querySelector('svg')).not.toBeNull();
    expect(within(key()).queryByText('X−')).toBeNull();
    await user.click(within(screen.getByRole('group', { name: 'Affichage de la touche' })).getByRole('button', { name: 'Hérité' }));
    expect(key().querySelector('svg')).toBeNull();
  });

  it('custom text shows on key and sticker; clearing restores the default', async () => {
    const user = await open();
    await user.click(screen.getByTestId('key-ArrowLeft'));
    const input = screen.getByLabelText('Texte de la touche');
    expect(input).toHaveAttribute('placeholder', 'X−');
    fireEvent.change(input, { target: { value: 'Gauche' } });
    expect(within(screen.getByTestId('key-ArrowLeft')).getByText('Gauche')).toBeInTheDocument();
    const sticker = () => within(screen.getByTestId('sticker-preview')).getAllByTestId('sticker').find((s) => s.dataset.code === 'ArrowLeft')!;
    expect(within(sticker()).getByText('Gauche')).toBeInTheDocument();
    expect(sticker().querySelector('svg')).not.toBeNull();
    fireEvent.change(input, { target: { value: '' } });
    expect(within(screen.getByTestId('key-ArrowLeft')).getByText('X−')).toBeInTheDocument();
    expect(within(sticker()).getByText('X−')).toBeInTheDocument();
  });
});
