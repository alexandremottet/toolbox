import type { ClientMsg, CncData, HubMsg, HubSnapshot, Revisioned } from '@toolbox/cnc-core';
import { ConflictError, type Link } from './types';

const TOKEN_KEY = 'cnc-token';

/** Token from `?token=` (stored per tab, stripped from the URL) or from a previous visit. */
export function readToken(): string | null {
  const params = new URLSearchParams(location.search);
  const fromUrl = params.get('token');
  try {
    if (fromUrl) {
      sessionStorage.setItem(TOKEN_KEY, fromUrl);
      params.delete('token');
      const q = params.size ? `?${params}` : '';
      history.replaceState(history.state, '', `${location.pathname}${q}${location.hash}`);
      return fromUrl;
    }
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return fromUrl;
  }
}

/** Phone: data over HTTP, machine over a websocket to the desktop hub. */
export function createRemoteLink(token: string): Link {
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
