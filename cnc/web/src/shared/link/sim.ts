import { GrblSim } from '@toolbox/cnc-core';
import type { Link } from './types';
import { createWebSerialLink, type SerialLike } from './webserial';

const FLAG = 'cnc-sim';

/** Dev only: `?sim` turns the simulator on (kept for the next loads), `?sim=0` off; `VITE_CNC_SIM=1` forces it. */
export function simRequested(): boolean {
  if (import.meta.env.VITE_CNC_SIM === '1') return true;
  try {
    const q = new URLSearchParams(location.search).get('sim');
    if (q !== null) localStorage.setItem(FLAG, q === '0' ? '0' : '1');
    return localStorage.getItem(FLAG) === '1';
  } catch {
    return false;
  }
}

export function leaveSim(): void {
  try {
    localStorage.setItem(FLAG, '0');
  } catch {}
  const url = new URL(location.href);
  url.searchParams.delete('sim');
  location.replace(url);
}

/** Web Serial link whose only port is a simulated GRBL; opening it is a power-up (the Arduino resets on DTR). */
export function createSimLink(sim = new GrblSim()): Link {
  const enc = new TextEncoder();
  let fail: ((e: Error) => void) | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  const handlers: ((e: Event) => void)[] = [];

  const port = {
    readable: null as ReadableStream<Uint8Array> | null,
    writable: null as WritableStream<Uint8Array> | null,
    async open() {
      port.readable = new ReadableStream<Uint8Array>({
        start(c) {
          sim.onData = (text) => {
            try {
              c.enqueue(enc.encode(text));
            } catch {}
          };
          fail = (e) => c.error(e);
        },
        cancel() {
          sim.onData = () => {};
        },
      });
      port.writable = new WritableStream<Uint8Array>({ write: (b) => sim.write(b) });
      timer = setInterval(() => sim.step(), 20);
      setTimeout(() => sim.boot(), 50);
    },
    async close() {
      clearInterval(timer);
      sim.onData = () => {};
      fail = null;
    },
    getInfo: () => ({ label: 'Simulateur GRBL' }),
  };

  const serial: SerialLike = {
    getPorts: async () => [port],
    requestPort: async () => port,
    addEventListener: (type, cb) => {
      if (type === 'disconnect') handlers.push(cb);
    },
  };

  const link = createWebSerialLink(serial);
  delete link.requestPort;
  link.sim = {
    sim,
    unplug() {
      fail?.(new Error('Câble débranché (simulé)'));
    },
  };
  return link;
}
