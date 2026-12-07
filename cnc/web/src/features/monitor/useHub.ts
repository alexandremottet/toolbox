import { useEffect, useReducer } from 'react';
import { parseStatus, type HubMsg, type JobInfo, type MachineStatus } from '@toolbox/cnc-core';
import type { Link } from '../../shared/link';

export interface HubView {
  /** Link to the hub. */
  up: boolean;
  /** Hub to the machine. */
  connected: boolean;
  status: MachineStatus | null;
  job: JobInfo;
  /** Hub clock minus this computer's, ms. */
  skew: number;
}

const INITIAL: HubView = { up: false, connected: false, status: null, job: { state: 'idle', name: '', acked: 0, total: 0 }, skew: 0 };

type Action = { t: 'up'; up: boolean } | { t: 'msg'; msg: HubMsg; at: number };

function reduce(s: HubView, a: Action): HubView {
  if (a.t === 'up') return { ...s, up: a.up };
  const m = a.msg;
  switch (m.t) {
    case 'conn':
      return { ...s, connected: m.connected, status: m.connected ? s.status : null };
    case 'status':
      return { ...s, status: parseStatus(m.raw, s.status?.wco) ?? s.status };
    case 'job':
      return { ...s, job: m.job };
    case 'snapshot':
      return {
        ...s,
        connected: m.snap.connected,
        job: m.snap.job,
        status: m.snap.lastStatus ? parseStatus(m.snap.lastStatus, s.status?.wco) : null,
        skew: m.snap.now === undefined ? s.skew : m.snap.now - a.at,
      };
    default:
      return s;
  }
}

/** What a monitor needs from the hub: link, machine state and job, without the app data. */
export function useHub(link: Link): HubView {
  const [state, dispatch] = useReducer(reduce, INITIAL);
  useEffect(() => {
    const onMsg = (msg: HubMsg) => dispatch({ t: 'msg', msg, at: Date.now() });
    const offMsg = link.subscribe(onMsg);
    const offUp = link.onUp((up) => dispatch({ t: 'up', up }));
    void link.snapshot().then((snap) => snap && onMsg({ t: 'snapshot', snap }));
    return () => {
      offMsg();
      offUp();
    };
  }, [link]);
  return state;
}
