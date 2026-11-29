import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../src/app/App';

describe('App', () => {
  it('lists templates and switches the preview', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getAllByRole('img', { name: /Équerre plate — bras horizontal à DROITE/ }).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: /Gabarit équerre à goussets/ }));
    expect(screen.getAllByRole('img', { name: /Gabarit équerre à goussets/ }).length).toBeGreaterThan(0);
    expect(location.search).toBe('?t=gabarit-goussets');
  });

  it('prints through the browser outside the desktop shell', async () => {
    const user = userEvent.setup();
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Imprimer/ }));
    expect(print).toHaveBeenCalledOnce();
  });

  it('updates the drawing from parameters', async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);
    const input = screen.getByRole('spinbutton', { name: /Ø trous/ });
    await user.clear(input);
    await user.type(input, '8');
    const r = container.querySelector('main svg circle[fill="#fff"]')!.getAttribute('r');
    expect(r).toBe('4');
  });
});
