import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HubMsg } from '@toolbox/cnc-core';
import { createLink, createSimLink } from '../src/shared/link';

const until = (fn: () => boolean) => vi.waitFor(() => expect(fn()).toBe(true), { timeout: 10000 });

afterEach(() => {
  localStorage.clear();
  history.replaceState(null, '', '/');
});

describe('simulator link', () => {
  it('lists one simulated port, boots GRBL on connect and answers $$', async () => {
    const link = createSimLink();
    const msgs: HubMsg[] = [];
    link.subscribe((m) => msgs.push(m));
    link.send({ t: 'ports' });
    await until(() => msgs.some((m) => m.t === 'ports'));
    const ports = msgs.find((m): m is Extract<HubMsg, { t: 'ports' }> => m.t === 'ports')!.ports;
    expect(ports).toEqual([{ name: 'serial-0', label: 'Simulateur GRBL' }]);
    link.send({ t: 'connect', port: 'serial-0', baud: 115200 });
    await until(() => msgs.some((m) => m.t === 'line' && m.text.startsWith('Grbl ')));
    link.send({ t: 'send', lines: ['$$'] });
    await until(() => msgs.some((m) => m.t === 'line' && m.text === '$22=1'));
    await until(() => msgs.some((m) => m.t === 'status'));
    link.sim!.unplug();
    await until(() => msgs.some((m) => m.t === 'conn' && !m.connected && m.error === 'Câble débranché (simulé)'));
    expect(link.requestPort).toBeUndefined();
  });

  it('is off unless asked with ?sim, which is remembered until ?sim=0', () => {
    expect(createLink().sim).toBeUndefined();
    history.replaceState(null, '', '/?sim');
    expect(createLink().sim).toBeDefined();
    history.replaceState(null, '', '/');
    expect(createLink().sim).toBeDefined();
    history.replaceState(null, '', '/?sim=0');
    expect(createLink().sim).toBeUndefined();
  });
});
