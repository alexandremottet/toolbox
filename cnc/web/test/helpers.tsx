import type { ClientMsg, HubMsg, HubSnapshot } from '@toolbox/cnc-core';
import { createWebLink, type Link } from '../src/shared/link';

/** Link with a machine hub that records what the UI sends. */
export function fakeLink(snap?: Partial<HubSnapshot>) {
  const sent: ClientMsg[] = [];
  const listeners = new Set<(m: HubMsg) => void>();
  const base = createWebLink();
  const snapshot: HubSnapshot = {
    connected: true,
    port: '/dev/ttyUSB0',
    lastStatus: '<Idle|MPos:1.000,2.000,3.000|FS:0,0>',
    job: { state: 'idle', name: '', acked: 0, total: 0 },
    rev: 0,
    ...snap,
  };
  const link: Link = {
    ...base,
    kind: 'desktop',
    machine: true,
    send: (m) => void sent.push(m),
    snapshot: async () => snapshot,
    subscribe: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    onUp: (cb) => {
      cb(true);
      return () => {};
    },
  };
  return { link, sent, emit: (m: HubMsg) => listeners.forEach((l) => l(m)) };
}
