import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HubMsg } from '@toolbox/cnc-core';
import { createLink, createWebSerialLink } from '../src/shared/link';

function fakeSerial() {
  const written: string[] = [];
  let push!: (s: string) => void;
  const dec = new TextDecoder();
  const readable = new ReadableStream<Uint8Array>({
    start(c) {
      push = (s) => c.enqueue(new TextEncoder().encode(s));
    },
  });
  const writable = new WritableStream<Uint8Array>({ write: (b) => void written.push(dec.decode(b)) });
  const port = {
    readable,
    writable,
    open: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
    getInfo: () => ({ usbVendorId: 0x1a86, usbProductId: 0x7523 }),
  };
  const handlers: Record<string, ((e: Event) => void)[]> = {};
  const serial = {
    getPorts: async () => [port],
    requestPort: vi.fn(async () => port),
    addEventListener: (t: string, cb: (e: Event) => void) => void (handlers[t] ??= []).push(cb),
  };
  Object.defineProperty(navigator, 'serial', { value: serial, configurable: true });
  return { port, serial, written, push, handlers };
}

const until = async (fn: () => boolean) => {
  for (let i = 0; i < 100 && !fn(); i++) await new Promise((r) => setTimeout(r, 5));
  expect(fn()).toBe(true);
};

afterEach(() => {
  Reflect.deleteProperty(navigator, 'serial');
});

describe('web serial adapter', () => {
  it('is chosen by createLink when navigator.serial exists', () => {
    fakeSerial();
    expect(createLink().kind).toBe('webserial');
  });

  it('lists ports, connects, writes a line and routes rx to subscribers', async () => {
    const f = fakeSerial();
    const link = createWebSerialLink();
    const got: HubMsg[] = [];
    link.subscribe((m) => got.push(m));

    link.send({ t: 'ports' });
    await until(() => got.some((m) => m.t === 'ports'));
    expect(got.find((m) => m.t === 'ports')).toEqual({ t: 'ports', ports: [{ name: 'serial-0', label: 'USB 1a86:7523' }] });

    link.send({ t: 'connect', port: 'serial-0', baud: 115200 });
    await until(() => got.some((m) => m.t === 'conn' && m.connected));
    expect(f.port.open).toHaveBeenCalledWith({ baudRate: 115200 });

    f.push("Grbl 1.1h ['$' for help]\r\n");
    link.send({ t: 'send', lines: ['$H'] });
    await until(() => f.written.some((w) => w.includes('$H\n')));

    f.push('ok\r\n');
    await until(() => got.some((m) => m.t === 'line' && m.dir === 'rx' && m.text === 'ok'));

    link.send({ t: 'disconnect' });
    await until(() => got.some((m) => m.t === 'conn' && !m.connected));
    expect(f.port.close).toHaveBeenCalled();
  });

  it('requestPort asks the browser then re-emits the ports', async () => {
    const f = fakeSerial();
    const link = createWebSerialLink();
    const got: HubMsg[] = [];
    link.subscribe((m) => got.push(m));
    await link.requestPort?.();
    expect(f.serial.requestPort).toHaveBeenCalled();
    expect(got.some((m) => m.t === 'ports')).toBe(true);
  });
});
