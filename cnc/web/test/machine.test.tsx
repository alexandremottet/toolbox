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

  it('disables jog while disconnected', async () => {
    const user = userEvent.setup();
    const { link } = fakeLink({ connected: false, lastStatus: undefined });
    render(<App link={link} />);
    await user.click(await screen.findByRole('button', { name: 'Machine' }));
    expect(await screen.findByRole('button', { name: 'Jog X+' })).toBeDisabled();
  });
});
