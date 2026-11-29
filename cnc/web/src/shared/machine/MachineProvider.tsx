import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { parseStatus, type ClientMsg, type HubMsg, type JobInfo, type MachineStatus, type PortInfo, type Realtime, type Xyz } from '@toolbox/cnc-core';
import { useData } from '../data';
import { useLink } from '../link';

export interface ConsoleLine {
  id: number;
  dir: 'rx' | 'tx';
  text: string;
}

interface State {
  up: boolean;
  connected: boolean;
  port?: string;
  error?: string;
  ports: PortInfo[];
  status: MachineStatus | null;
  /** MPos where the last homing cycle ended (this session). */
  home?: Xyz;
  job: JobInfo;
  lines: ConsoleLine[];
  nextId: number;
}

const MAX_LINES = 200;
const IDLE_JOB: JobInfo = { state: 'idle', name: '', acked: 0, total: 0 };

type Action = { t: 'msg'; msg: HubMsg } | { t: 'up'; up: boolean };

function reduce(s: State, a: Action): State {
  if (a.t === 'up') return { ...s, up: a.up };
  const m = a.msg;
  switch (m.t) {
    case 'ports':
      return { ...s, ports: m.ports };
    case 'conn':
      return { ...s, connected: m.connected, port: m.port, error: m.error, status: m.connected ? s.status : null, home: m.connected ? s.home : undefined };
    case 'line': {
      const lines = [...s.lines, { id: s.nextId, dir: m.dir, text: m.text }].slice(-MAX_LINES);
      return { ...s, lines, nextId: s.nextId + 1 };
    }
    case 'status': {
      const st = parseStatus(m.raw, s.status?.wco);
      if (!st) return s;
      const homed = s.status?.state === 'Home' && st.state === 'Idle';
      return { ...s, status: st, home: homed ? st.mpos : s.home };
    }
    case 'job':
      return { ...s, job: m.job };
    case 'snapshot': {
      const st = m.snap.lastStatus ? parseStatus(m.snap.lastStatus, s.status?.wco) : null;
      return { ...s, connected: m.snap.connected, port: m.snap.port, job: m.snap.job, status: st ?? (m.snap.connected ? s.status : null) };
    }
    default:
      return s;
  }
}

export interface MachineApi extends Omit<State, 'nextId'> {
  enabled: boolean;
  send: (msg: ClientMsg) => void;
  sendLines: (lines: string[]) => void;
  realtime: (cmd: Realtime) => void;
  /** Selected jog step (mm), shared by the jog pad and the keyboard. */
  step: number;
  setStep: (n: number) => void;
  /** Next / previous step of settings.jog.steps, wrapping; returns the new step. */
  cycleStep: (dir: 1 | -1) => number;
  /** Last param values typed per template id (session memory, shared by the panel and the keyboard). */
  runValues: Record<string, Record<string, number>>;
  setRunValues: (templateId: string, values: Record<string, number>) => void;
}

const Ctx = createContext<MachineApi | null>(null);

export const useMachine = (): MachineApi => {
  const v = useContext(Ctx);
  if (!v) throw new Error('MachineProvider missing');
  return v;
};

export function MachineProvider({ children }: { children: ReactNode }) {
  const link = useLink();
  const [s, dispatch] = useReducer(reduce, {
    up: link.kind !== 'remote',
    connected: false,
    ports: [],
    status: null,
    job: IDLE_JOB,
    lines: [],
    nextId: 0,
  });
  const initialised = useRef(false);
  const { data } = useData();
  const steps = data.settings.jog.steps;
  const [picked, setPicked] = useState<number>();
  const [runValues, setRunValuesState] = useState<Record<string, Record<string, number>>>({});
  const setRunValues = useCallback((id: string, v: Record<string, number>) => setRunValuesState((r) => ({ ...r, [id]: v })), []);
  const step = picked !== undefined && steps.includes(picked) ? picked : (steps[1] ?? steps[0] ?? 1);
  const cycleStep = useCallback(
    (dir: 1 | -1) => {
      const i = steps.indexOf(step);
      const next = steps[(i + dir + steps.length) % steps.length] ?? step;
      setPicked(next);
      return next;
    },
    [steps, step],
  );

  useEffect(() => {
    if (!link.machine) return;
    const offMsg = link.subscribe((msg) => dispatch({ t: 'msg', msg }));
    const offUp = link.onUp((up) => dispatch({ t: 'up', up }));
    if (!initialised.current) {
      initialised.current = true;
      void link
        .snapshot()
        .then((snap) => snap && dispatch({ t: 'msg', msg: { t: 'snapshot', snap } }))
        .catch(() => {});
    }
    return () => {
      offMsg();
      offUp();
    };
  }, [link]);

  useEffect(() => {
    if (link.machine && s.up) link.send({ t: 'ports' });
  }, [link, s.up]);

  const send = useCallback((msg: ClientMsg) => link.send(msg), [link]);
  const sendLines = useCallback((lines: string[]) => lines.length && link.send({ t: 'send', lines }), [link]);
  const realtime = useCallback((cmd: Realtime) => link.send({ t: 'realtime', cmd }), [link]);

  const value = useMemo<MachineApi>(() => {
    const { nextId: _n, ...rest } = s;
    return { ...rest, enabled: link.machine, send, sendLines, realtime, step, setStep: setPicked, cycleStep, runValues, setRunValues };
  }, [s, link.machine, send, sendLines, realtime, step, cycleStep, runValues, setRunValues]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
