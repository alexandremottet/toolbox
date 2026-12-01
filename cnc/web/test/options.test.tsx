import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { defaultData, newProject, newTemplate } from '@toolbox/cnc-core';
import { App } from '../src/app/App';
import { fakeLink } from './helpers';

const label = { pause: 'Couper la broche en pause', keepZ: 'Garder le Z actuel pour aller en XY' };

describe('machine options', () => {
  it('stops the spindle once the hold is complete, unless turned off on the control screen', async () => {
    const user = userEvent.setup();
    const { link, sent, emit } = fakeLink();
    render(<App link={link} />);
    await user.click(await screen.findByRole('button', { name: 'Machine' }));
    await screen.findByText('Idle');
    const spindleStops = () => sent.filter((m) => m.t === 'realtime' && m.cmd === 'spindleStop').length;
    const pauseJob = async () => {
      act(() => {
        emit({ t: 'job', job: { state: 'running', name: 'a', acked: 1, total: 10 } });
        emit({ t: 'status', raw: '<Run|MPos:0.000,0.000,-1.000|FS:500,10000>' });
      });
      await user.click(screen.getByRole('button', { name: 'Pause' }));
      expect(sent.at(-1)).toEqual({ t: 'realtime', cmd: 'hold' });
      act(() => emit({ t: 'status', raw: '<Hold:1|MPos:0.000,0.000,-1.000|FS:200,10000>' }));
      act(() => emit({ t: 'status', raw: '<Hold:0|MPos:0.000,0.000,-1.000|FS:0,10000>' }));
    };

    await pauseJob();
    expect(spindleStops()).toBe(1);
    act(() => emit({ t: 'status', raw: '<Hold:0|MPos:0.000,0.000,-1.000|FS:0,0>' }));
    expect(spindleStops()).toBe(1);

    const opts = screen.getByRole('region', { name: 'Options de pilotage' });
    await user.click(within(opts).getByRole('checkbox', { name: label.pause }));
    expect(within(opts).getByRole('button', { name: `${label.pause} : revenir au réglage du projet` })).toBeInTheDocument();
    await pauseJob();
    expect(spindleStops()).toBe(1);

    await user.click(within(opts).getByRole('button', { name: `${label.pause} : revenir au réglage du projet` }));
    expect(within(opts).getByRole('checkbox', { name: label.pause })).toBeChecked();
  });

  it('cascades global settings, project overrides and the control screen', async () => {
    const user = userEvent.setup();
    const h = fakeLink();
    const data = defaultData();
    const project = newProject('Projet A');
    project.templates.push(newTemplate('Gabarit A'));
    data.projects.push(project);
    h.link.loadData = async () => ({ rev: 1, data });
    render(<App link={h.link} />);

    await user.click(await screen.findByRole('button', { name: 'Réglages' }));
    await user.click(within(screen.getByRole('region', { name: 'Comportement machine' })).getByRole('checkbox', { name: label.keepZ }));

    await user.click(screen.getByRole('button', { name: 'Projets' }));
    await user.click(screen.getByRole('button', { name: 'Ouvrir le projet Projet A' }));
    const proj = screen.getByRole('region', { name: 'Options machine du projet' });
    expect(within(proj).getByRole('checkbox', { name: label.keepZ })).not.toBeChecked();
    expect(within(proj).getByTestId('option-from-keepZ')).toHaveTextContent('Réglages');
    await user.click(within(proj).getByRole('checkbox', { name: label.keepZ }));
    expect(within(proj).getByRole('checkbox', { name: label.keepZ })).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Machine' }));
    await screen.findByText('Idle');
    const ctl = screen.getByRole('region', { name: 'Options de pilotage' });
    expect(ctl).toHaveTextContent('Projet « Projet A »');
    expect(within(ctl).getByRole('checkbox', { name: label.keepZ })).toBeChecked();
    expect(within(ctl).getByTestId('option-from-keepZ')).toHaveTextContent('Projet');
    await user.click(screen.getByRole('button', { name: 'Aller à X0 Y0' }));
    expect(h.sent).toContainEqual({ t: 'send', lines: ['G90 G0 X0 Y0'] });

    await user.click(within(ctl).getByRole('checkbox', { name: label.keepZ }));
    await user.click(screen.getByRole('button', { name: 'Aller à X0 Y0' }));
    expect(h.sent).toContainEqual({ t: 'send', lines: ['G53 G0 Z-1', 'G90 G0 X0 Y0'] });

    await user.click(screen.getByRole('button', { name: 'Projets' }));
    await user.click(within(screen.getByRole('region', { name: 'Options machine du projet' })).getByRole('button', { name: `${label.keepZ} : revenir aux réglages globaux` }));
    expect(within(screen.getByRole('region', { name: 'Options machine du projet' })).getByRole('checkbox', { name: label.keepZ })).not.toBeChecked();
  });
});
