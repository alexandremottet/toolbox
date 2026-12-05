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

  it('clears a limit alarm like OpenBuilds: reset, $X, then jog in any direction, and again if it re-triggers', async () => {
    const user = userEvent.setup();
    const { link, sent, emit } = fakeLink({ lastStatus: '<Alarm|MPos:-299.000,2.000,3.000|FS:0,0|Pn:X>' });
    render(<App link={link} />);
    await user.click(await screen.findByRole('button', { name: 'Machine' }));
    expect(await screen.findByText(/Fin de course X appuyé/)).toBeInTheDocument();
    sent.length = 0;
    await user.click(screen.getByRole('button', { name: 'Effacer l’alarme' }));
    expect(sent).toEqual([{ t: 'realtime', cmd: 'reset' }]);
    act(() => emit({ t: 'line', dir: 'rx', text: "Grbl 1.1h ['$' for help]" }));
    expect(sent).toContainEqual({ t: 'send', lines: ['$X'] });
    act(() => emit({ t: 'status', raw: '<Idle|MPos:-299.000,2.000,3.000|FS:0,0|Pn:X>' }));
    sent.length = 0;
    await user.click(screen.getByRole('button', { name: 'Jog X−' }));
    expect(sent).toEqual([{ t: 'send', lines: ['$J=G91 G21 X-1 F2000'] }]);
    act(() => {
      emit({ t: 'line', dir: 'rx', text: 'ALARM:1' });
      emit({ t: 'status', raw: '<Alarm|MPos:-300.000,2.000,3.000|FS:0,0>' });
    });
    sent.length = 0;
    await user.click(screen.getByRole('button', { name: 'Jog X+' }));
    expect(sent).toEqual([{ t: 'realtime', cmd: 'reset' }]);
    act(() => emit({ t: 'line', dir: 'rx', text: "Grbl 1.1h ['$' for help]" }));
    expect(sent).toContainEqual({ t: 'send', lines: ['$X', '$J=G91 G21 X1 F2000'] });
  });

  it('reads the machine home and corner on connect, a real homing replaces them, and the first hole is taught in one click', async () => {
    const user = userEvent.setup();
    const { link, sent, emit } = fakeLink();
    render(<App link={link} />);
    await user.click(await screen.findByRole('button', { name: 'Machine' }));
    await screen.findByText('Idle');
    expect(sent).toContainEqual({ t: 'send', lines: ['$$'] });
    act(() => {
      for (const text of ['$23=3', '$27=1', '$130=300', '$131=200']) emit({ t: 'line', dir: 'rx', text });
    });
    expect(await screen.findByTestId('grid-pos')).toHaveTextContent('MPos X-299.000 Y-199.000');
    expect(screen.getByText(/calculé depuis GRBL/)).toBeInTheDocument();
    act(() => emit({ t: 'status', raw: '<Home|MPos:-300.000,-200.000,-1.000|FS:0,0>' }));
    act(() => emit({ t: 'status', raw: '<Idle|MPos:-300.000,-200.000,-1.000|FS:0,0>' }));
    expect(await screen.findByTestId('grid-pos')).toHaveTextContent('MPos X-300.000 Y-200.000');
    expect(screen.getByText(/mesuré au dernier \$H/)).toBeInTheDocument();
    act(() => emit({ t: 'status', raw: '<Idle|MPos:-280.000,-185.000,-1.000|FS:0,0>' }));
    await user.click(screen.getByRole('button', { name: 'Le trou 1·1 est ici' }));
    await user.click(await screen.findByRole('button', { name: /Confirmer|Oui/ }));
    expect(await screen.findByTestId('grid-pos')).toHaveTextContent('MPos X-280.000 Y-185.000');
    await user.click(screen.getByRole('button', { name: 'Réglages' }));
    expect(screen.getByRole('radio', { name: 'Home avant gauche' })).toHaveAttribute('aria-checked', 'true');
    await user.click(screen.getByRole('radio', { name: 'Home avant droit' }));
    expect(screen.getByRole('radio', { name: 'Home avant droit' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('checkbox', { name: 'Coin lu sur la machine' })).not.toBeChecked();
  });

  it('disables jog while disconnected', async () => {
    const user = userEvent.setup();
    const { link } = fakeLink({ connected: false, lastStatus: undefined });
    render(<App link={link} />);
    await user.click(await screen.findByRole('button', { name: 'Machine' }));
    expect(await screen.findByRole('button', { name: 'Jog X+' })).toBeDisabled();
  });

  it('counts machine coordinates from the home when the setting asks for it', async () => {
    const user = userEvent.setup();
    const { link, emit } = fakeLink();
    render(<App link={link} />);
    await user.click(await screen.findByRole('button', { name: 'Réglages' }));
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Coordonnées machine' }), 'home');
    await user.click(screen.getByRole('button', { name: 'Machine' }));
    await screen.findByText('Idle');
    expect(screen.getByText('Machine (depuis home)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Voir depuis home' })).not.toBeInTheDocument();
    act(() => emit({ t: 'status', raw: '<Home|MPos:-300.000,-200.000,-1.000|FS:0,0>' }));
    act(() => emit({ t: 'status', raw: '<Idle|MPos:-300.000,-200.000,-1.000|FS:0,0>' }));
    act(() => emit({ t: 'status', raw: '<Idle|MPos:-290.000,-195.500,-1.000|FS:0,0>' }));
    expect(await screen.findByText('10.000')).toBeInTheDocument();
    expect(screen.getByText('4.500')).toBeInTheDocument();
  });
});
