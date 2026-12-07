import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { ClientMsg, CncData, HubMsg, HubSnapshot, JobProgram, Revisioned } from '@toolbox/cnc-core';
import { ConflictError, isConflict, type Discovery, type Link, type ServerInfo, type ServerSettings } from './types';

/** Tauri desktop: the Rust hub owns the serial port, the data file and the phone server. */
export function createDesktopLink(): Link {
  return {
    kind: 'desktop',
    machine: true,
    loadData: () => invoke<Revisioned>('cnc_data_load'),
    async saveData(rev: number, data: CncData) {
      try {
        return await invoke<number>('cnc_data_save', { rev, data });
      } catch (e) {
        throw isConflict(e) ? new ConflictError() : e;
      }
    },
    send(msg: ClientMsg) {
      void invoke('cnc_send', { msg });
    },
    snapshot: () => invoke<HubSnapshot>('cnc_snapshot'),
    jobProgram: () => invoke<JobProgram>('cnc_job_program'),
    subscribe(cb) {
      let off: (() => void) | undefined;
      let cancelled = false;
      void listen('cnc', (e) => cb(e.payload as HubMsg)).then((un) => {
        if (cancelled) un();
        else off = un;
      });
      return () => {
        cancelled = true;
        off?.();
      };
    },
    onUp: (cb) => {
      cb(true);
      return () => {};
    },
    onCloseBlocked(cb) {
      let off: (() => void) | undefined;
      let cancelled = false;
      void listen('cnc-close-blocked', () => cb()).then((un) => (cancelled ? un() : (off = un)));
      return () => {
        cancelled = true;
        off?.();
      };
    },
    openMonitor: ({ host, code, name }) => invoke<void>('cnc_monitor_open', { host, code, title: name }),
    discover: () => invoke<Discovery>('cnc_discover'),
    server: {
      start: () => invoke<ServerInfo>('cnc_server_start'),
      stop: () => invoke<void>('cnc_server_stop'),
      info: () => invoke<ServerInfo | null>('cnc_server_info'),
      settings: () => invoke<ServerSettings>('cnc_server_settings'),
      setAutostart: (on) => invoke<void>('cnc_server_autostart', { on }),
    },
  };
}
