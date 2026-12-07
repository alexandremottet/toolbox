import type { ClientMsg, CncData, HubMsg, HubSnapshot, JobProgram, Revisioned } from '@toolbox/cnc-core';
import { ConflictError, type Link } from './types';

const TOKEN_KEY = 'cnc-token';
const MONITOR_KEY = 'cnc-monitor';

export interface Access {
  key: string;
  role?: 'monitor';
}

/** Key from `?token=` (pendant) or `?monitor=` (read-only), stored per tab and stripped from the URL, or from a previous visit. */
export function readAccess(): Access | null {
  const params = new URLSearchParams(location.search);
  const monitor = params.get('monitor');
  const fromUrl = monitor ?? params.get('token');
  const found = (key: string, isMonitor: boolean): Access => (isMonitor ? { key, role: 'monitor' } : { key });
  try {
    if (fromUrl) {
      sessionStorage.setItem(TOKEN_KEY, fromUrl);
      if (monitor) sessionStorage.setItem(MONITOR_KEY, '1');
      else sessionStorage.removeItem(MONITOR_KEY);
      params.delete('token');
      params.delete('monitor');
      const q = params.size ? `?${params}` : '';
      history.replaceState(history.state, '', `${location.pathname}${q}${location.hash}`);
      return found(fromUrl, !!monitor);
    }
    const stored = sessionStorage.getItem(TOKEN_KEY);
    return stored ? found(stored, sessionStorage.getItem(MONITOR_KEY) === '1') : null;
  } catch {
    return fromUrl ? found(fromUrl, !!monitor) : null;
  }
}

/** Phone or monitor: data over HTTP, machine over a websocket to the desktop hub. The hub enforces the role. */
export function createRemoteLink(token: string, role?: 'monitor'): Link {
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const listeners = new Set<(m: HubMsg) => void>();
  const upListeners = new Set<(up: boolean) => void>();
  let ws: WebSocket | null = null;
  let up = false;
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const setUp = (v: boolean) => {
    up = v;
    upListeners.forEach((cb) => cb(v));
  };

  const connect = () => {
    if (typeof WebSocket === 'undefined') return;
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const sock = new WebSocket(`${proto}://${location.host}/api/ws?token=${encodeURIComponent(token)}`);
    ws = sock;
    sock.onopen = () => {
      attempt = 0;
      setUp(true);
    };
    sock.onmessage = (e) => {
      try {
        const msg = JSON.parse(String(e.data)) as HubMsg;
        listeners.forEach((cb) => cb(msg));
      } catch {}
    };
    sock.onclose = () => {
      if (ws !== sock) return;
      setUp(false);
      timer = setTimeout(connect, Math.min(10000, 500 * 2 ** attempt++));
    };
  };

  const ensure = () => {
    if (!ws) connect();
  };

  return {
    kind: 'remote',
    machine: true,
    role,
    async loadData() {
      const r = await fetch('/api/data', { headers });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()) as Revisioned;
    },
    async saveData(rev: number, data: CncData) {
      const r = await fetch('/api/data', { method: 'PUT', headers, body: JSON.stringify({ rev, data }) });
      if (r.status === 409) throw new ConflictError();
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return ((await r.json()) as { rev: number }).rev;
    },
    send(msg: ClientMsg) {
      if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg));
    },
    snapshot: async (): Promise<HubSnapshot | null> => null,
    async jobProgram() {
      const r = await fetch('/api/job', { headers });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()) as JobProgram;
    },
    subscribe(cb) {
      listeners.add(cb);
      ensure();
      return () => {
        listeners.delete(cb);
        if (listeners.size === 0 && upListeners.size === 0) {
          clearTimeout(timer);
          const s = ws;
          ws = null;
          s?.close();
        }
      };
    },
    onUp(cb) {
      upListeners.add(cb);
      cb(up);
      return () => upListeners.delete(cb);
    },
  };
}
