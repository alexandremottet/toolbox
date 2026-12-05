import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { defaultData, defaultKeymap, newId, type ClientMsg, type KeyBinding } from '@toolbox/cnc-core';
import { App } from '../src/app/App';
import { fakeLink } from './helpers';

const press = (code: string, key = code) => act(() => void fireEvent.keyDown(window, { code, key }));
const bind = (code: string, action: KeyBinding['action']): KeyBinding => ({
  id: newId(),
  code,
  label: code,
  ctrl: false,
  shift: false,
  alt: false,
  meta: false,
  confirm: false,
  action,
});
const machine = (sent: ClientMsg[]) => sent.filter((m) => m.t === 'realtime' || m.t === 'job.stop');

/** Machine app with a keymap of its own; none of them binds Escape unless given. */
async function setup(keymap: KeyBinding[]) {
  const h = fakeLink();
  h.link.loadData = async () => {
    const data = defaultData();
    data.settings.keymap = keymap;
    return { rev: 1, data };
  };
  render(<App link={h.link} />);
  await screen.findByText('Idle');
  const state = (raw: string) => act(() => h.emit({ t: 'status', raw: `<${raw}|MPos:1.000,2.000,3.000|FS:0,0>` }));
  return { ...h, state };
}

describe('double Escape cancels the command in progress', () => {
  it('cancels a homing started by mistake with two Escape presses', async () => {
    const h = await setup([bind('KeyZ', { kind: 'jogMode' })]);
    h.state('Home');
    press('Escape');
    press('Escape');
    expect(machine(h.sent)).toContainEqual({ t: 'realtime', cmd: 'reset' });
    expect(await screen.findByTestId('hud')).toHaveTextContent('Effacer l’alarme');
  });

  it('does not cancel anything with a single Escape, and says how to', async () => {
    const h = await setup([bind('KeyZ', { kind: 'jogMode' })]);
    h.state('Home');
    press('Escape');
    expect(machine(h.sent)).toEqual([]);
    expect(await screen.findByTestId('hud')).toHaveTextContent('Échap encore pour annuler');
  });

  it('says nothing and does nothing when the machine is idle', async () => {
    const h = await setup([bind('KeyZ', { kind: 'jogMode' })]);
    press('Escape');
    press('Escape');
    expect(machine(h.sent)).toEqual([]);
    expect(screen.queryByTestId('hud')).not.toBeInTheDocument();
  });

  it('cancels a jog in progress', async () => {
    const h = await setup([bind('KeyZ', { kind: 'jogMode' })]);
    h.state('Jog');
    press('Escape');
    press('Escape');
    expect(machine(h.sent)).toEqual([{ t: 'realtime', cmd: 'jogCancel' }]);
  });

  it('stops a running program', async () => {
    const h = await setup([bind('KeyZ', { kind: 'jogMode' })]);
    act(() => h.emit({ t: 'job', job: { state: 'running', name: 'a', acked: 1, total: 9 } }));
    press('Escape');
    expect(machine(h.sent)).toEqual([]);
    press('Escape');
    expect(machine(h.sent)).toEqual([{ t: 'job.stop' }]);
  });

  it('holds a manual move first and resets only once it has stopped', async () => {
    const h = await setup([bind('KeyZ', { kind: 'jogMode' })]);
    h.state('Run');
    press('Escape');
    press('Escape');
    expect(machine(h.sent)).toEqual([{ t: 'realtime', cmd: 'hold' }]);
    h.state('Hold:1');
    expect(machine(h.sent)).toEqual([{ t: 'realtime', cmd: 'hold' }]);
    h.state('Hold:0');
    expect(machine(h.sent)).toEqual([
      { t: 'realtime', cmd: 'hold' },
      { t: 'realtime', cmd: 'reset' },
    ]);
  });

  it('still cancels a homing when Escape is bound to the stop action', async () => {
    const h = await setup(defaultKeymap());
    h.state('Home');
    press('Escape');
    expect(machine(h.sent)).toEqual([]);
    press('Escape');
    expect(machine(h.sent)).toEqual([{ t: 'realtime', cmd: 'reset' }]);
  });

  it('leaves an Escape bound to another action to its binding', async () => {
    const h = await setup([bind('Escape', { kind: 'jogMode' })]);
    h.state('Home');
    press('Escape');
    press('Escape');
    expect(machine(h.sent)).toEqual([]);
  });

  it('Escape only closes an open list, even while homing', async () => {
    const h = await setup([bind('KeyT', { kind: 'pickTemplate' })]);
    h.state('Home');
    press('KeyT', 't');
    await screen.findByTestId('picker-overlay');
    press('Escape');
    expect(screen.queryByTestId('picker-overlay')).not.toBeInTheDocument();
    expect(machine(h.sent)).toEqual([]);
    expect(screen.queryByTestId('hud')).not.toBeInTheDocument();
  });
});
