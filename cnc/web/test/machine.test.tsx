import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../src/app/App';
import { createWebLink } from '../src/shared/link';
import { fakeLink } from './helpers';

describe('machine panel', () => {
  it('explains the missing link in plain web mode', async () => {
    const user = userEvent.setup();
    render(<App link={createWebLink()} />);
    await user.click(await screen.findByRole('button', { name: 'Machine' }));
    expect(screen.getByText(/pas disponible dans le navigateur/)).toBeInTheDocument();
  });

  it('jog button sends the expected message and DRO follows status', async () => {
    const user = userEvent.setup();
    const { link, sent, emit } = fakeLink();
    render(<App link={link} />);
    await user.click(await screen.findByRole('button', { name: 'Machine' }));
    const x = await screen.findByRole('button', { name: 'Jog X+' });
    await screen.findByText('Idle');
    await user.click(x);
    expect(sent).toContainEqual({ t: 'send', lines: ['$J=G91 G21 X1 F2000'] });
    await user.click(screen.getByRole('button', { name: 'Origine machine ($H)' }));
    expect(sent).toContainEqual({ t: 'send', lines: ['$H'] });
    act(() => emit({ t: 'status', raw: '<Alarm|MPos:5.000,6.000,7.000|FS:0,0>' }));
    expect(await screen.findByText('Alarm')).toBeInTheDocument();
  });

  it('toggles the DRO between work and since-home positions', async () => {
    const user = userEvent.setup();
    const { link, emit } = fakeLink();
    render(<App link={link} />);
    await user.click(await screen.findByRole('button', { name: 'Machine' }));
    await screen.findByText('Idle');
    await user.click(screen.getByRole('button', { name: 'Voir depuis home' }));
    expect(screen.getByText(/Faites un home/)).toBeInTheDocument();
    act(() => emit({ t: 'status', raw: '<Home|MPos:-300.000,-200.000,-1.000|FS:0,0>' }));
    act(() => emit({ t: 'status', raw: '<Idle|MPos:-300.000,-200.000,-1.000|FS:0,0>' }));
    act(() => emit({ t: 'status', raw: '<Idle|MPos:-290.000,-195.500,-1.000|FS:0,0>' }));
    expect(await screen.findByText('10.000')).toBeInTheDocument();
    expect(screen.getByText('4.500')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Voir pièce' }));
    expect(screen.queryByText('4.500')).not.toBeInTheDocument();
  });

  it('inverts an axis from the settings page', async () => {
    const user = userEvent.setup();
    const { link, sent, emit } = fakeLink();
    render(<App link={link} />);
    await user.click(await screen.findByRole('button', { name: 'Réglages' }));
    await user.click(await screen.findByRole('button', { name: 'Lire depuis la machine' }));
    expect(sent).toContainEqual({ t: 'send', lines: ['$$'] });
    act(() => {
      emit({ t: 'line', dir: 'rx', text: '$3=0' });
      emit({ t: 'line', dir: 'rx', text: '$23=3' });
    });
    const x = await screen.findByRole('checkbox', { name: 'Inverser X' });
    expect(x).not.toBeChecked();
    await user.click(x);
    expect(sent).toContainEqual({ t: 'send', lines: ['$3=1', '$23=2', '$$'] });
  });

  it('disables jog while disconnected', async () => {
    const user = userEvent.setup();
    const { link } = fakeLink({ connected: false, lastStatus: undefined });
    render(<App link={link} />);
    await user.click(await screen.findByRole('button', { name: 'Machine' }));
    expect(await screen.findByRole('button', { name: 'Jog X+' })).toBeDisabled();
  });
});
