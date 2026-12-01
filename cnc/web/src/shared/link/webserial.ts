import { GrblHub, type ClientMsg, type HubMsg, type PortInfo } from '@toolbox/cnc-core';
import { createWebLink } from './web';
import type { Link } from './types';

/* Minimal Web Serial typings (no DOM lib support). */
interface SerialPortLike {
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  open(o: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  /** `label` is not Web Serial: the dev simulator names its port with it. */
  getInfo(): { usbVendorId?: number; usbProductId?: number; label?: string };
}
export interface SerialLike {
  getPorts(): Promise<SerialPortLike[]>;
  requestPort(): Promise<SerialPortLike>;
  addEventListener(type: 'connect' | 'disconnect', cb: (e: Event) => void): void;
}

interface Session {
  port: SerialPortLike;
  reader: ReadableStreamDefaultReader<Uint8Array>;
  writer: WritableStreamDefaultWriter<Uint8Array>;
  loop: Promise<void>;
  tick: ReturnType<typeof setInterval>;
}

const hex = (n: number) => n.toString(16).padStart(4, '0');
const msgOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Chrome/Edge: data in IndexedDB, machine over Web Serial driven by the in-tab GRBL hub. */
export function createWebSerialLink(serial: SerialLike = (navigator as unknown as { serial: SerialLike }).serial): Link {
  const base = createWebLink();
  const listeners = new Set<(m: HubMsg) => void>();
  const emit = (m: HubMsg) => listeners.forEach((cb) => cb(m));
  let session = null as Session | null;
  const current = () => session;

  const hub = new GrblHub({
    write: (bytes) => {
      const s = session;
      if (s) s.writer.write(bytes).catch((e) => void close(msgOf(e)));
    },
    emit,
  });

  const emitPorts = async () => {
    const list = await serial.getPorts().catch(() => [] as SerialPortLike[]);
    const ports: PortInfo[] = list.map((p, i) => {
      const { usbVendorId: v, usbProductId: d, label } = p.getInfo();
      return { name: `serial-${i}`, label: label ?? (v !== undefined && d !== undefined ? `USB ${hex(v)}:${hex(d)}` : `Port série ${i + 1}`) };
    });
    emit({ t: 'ports', ports });
  };

  async function close(error?: string) {
    const s = session;
    if (!s) return;
    session = null;
    clearInterval(s.tick);
    try {
      await s.reader.cancel();
    } catch {}
    await s.loop;
    try {
      s.writer.releaseLock();
    } catch {}
    try {
      await s.port.close();
    } catch {}
    hub.disconnected(error);
  }

  async function connect(name: string, baud: number) {
    if (session) return;
    const idx = Number(name.replace('serial-', ''));
    const port = (await serial.getPorts())[idx];
    if (!port) return hub.disconnected('Port introuvable');
    try {
      await port.open({ baudRate: baud });
      if (!port.readable || !port.writable) throw new Error('Port non lisible');
    } catch (e) {
      return hub.disconnected(`Ouverture impossible : ${msgOf(e)}`);
    }
    const reader = port.readable.getReader();
    const writer = port.writable.getWriter();
    const dec = new TextDecoder();
    const loop = (async () => {
      let err: string | undefined;
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          if (value) hub.rx(dec.decode(value, { stream: true }));
        }
      } catch (e) {
        err = msgOf(e);
      } finally {
        try {
          reader.releaseLock();
        } catch {}
      }
      if (current()?.port === port) void close(err ?? 'Port fermé');
    })();
    session = { port, reader, writer, loop, tick: setInterval(() => hub.tick(), 200) };
    hub.connected(name);
  }

  serial.addEventListener('disconnect', (e) => {
    if (session && (e.target as unknown) === session.port) void close('Câble débranché');
    else void emitPorts();
  });
  serial.addEventListener('connect', () => void emitPorts());

  return {
    ...base,
    kind: 'webserial',
    machine: true,
    send(msg: ClientMsg) {
      if (msg.t === 'ports') void emitPorts();
      else if (msg.t === 'connect') void connect(msg.port, msg.baud);
      else if (msg.t === 'disconnect') void close();
      else hub.handle(msg);
    },
    snapshot: async () => hub.snapshot(),
    subscribe(cb) {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
    onUp: (cb) => {
      cb(true);
      return () => {};
    },
    async requestPort() {
      await serial.requestPort();
      await emitPorts();
    },
  };
}
