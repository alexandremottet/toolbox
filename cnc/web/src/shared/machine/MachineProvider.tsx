import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import {
  alarmCode,
  homeFromGrblSettings,
  migrateGrid,
  isCriticalAlarm,
  jogCommand,
  jogGuard,
  limitAxes,
  parseGrblSettings,
  parseStatus,
  recoveryLines,
  stuckAxes,
  type Axis,
  type ClientMsg,
  type HubMsg,
  type JobInfo,
  type JogGuard,
  type JogGuardInput,
  type MachineStatus,
  type PortInfo,
  type Realtime,
  type Xyz,
} from '@toolbox/cnc-core';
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
  /** GRBL `$N` settings seen in the console (read with `$$` or sent). */
  grbl: Record<number, number>;
  /** Last ALARM code since GRBL booted. */
  alarm?: number;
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
      return m.connected
        ? { ...s, connected: true, port: m.port, error: m.error }
        : { ...s, connected: false, port: m.port, error: m.error, status: null, home: undefined, grbl: {}, alarm: undefined };
    case 'line': {
      const lines = [...s.lines, { id: s.nextId, dir: m.dir, text: m.text }].slice(-MAX_LINES);
      const next: State = { ...s, lines, nextId: s.nextId + 1 };
      const set = parseGrblSettings([m.text]);
      if (Object.keys(set).length) next.grbl = { ...s.grbl, ...set };
      if (m.dir === 'rx') {
        const code = alarmCode(m.text);
        if (code !== undefined) next.alarm = code;
        else if (m.text.startsWith('Grbl ')) next.alarm = undefined;
      }
      return next;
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
  /** Jogs by the selected step, unlocking GRBL when needed; returns why it was refused, else null. */
  jog: (axis: Axis, dir: 1 | -1) => string | null;
  /** What jog(axis, dir) would do now. */
  jogCheck: (axis: Axis, dir: 1 | -1) => JogGuard;
  jogInput: JogGuardInput;
  /** Limit settings turned off to free a switch, restored once it is released (e.g. `$21=1`). */
  limitsOff: string[];
  restoreLimits: () => void;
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
    grbl: {},
  });
  const initialised = useRef(false);
  const { data, update } = useData();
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

  const asked = useRef(false);
  const idleJob = s.job.state === 'idle' || s.job.state === 'done' || s.job.state === 'error' || s.job.state === 'stopped';
  useEffect(() => {
    if (!s.connected) asked.current = false;
    else if (s.status && idleJob && !asked.current && s.grbl[23] === undefined) {
      asked.current = true;
      sendLines(['$$']);
    }
  }, [s.connected, s.status, idleJob, s.grbl, sendLines]);

  const settings = data.settings;
  useEffect(() => {
    const cur = settings.machineHome;
    const measured = s.home;
    const computed = cur?.measured ? undefined : homeFromGrblSettings(s.grbl);
    const next = measured ? { x: measured.x, y: measured.y, measured: true } : computed ? { ...computed, measured: false } : cur;
    const homeChanged = !!next && (!cur || cur.measured !== next.measured || Math.abs(cur.x - next.x) > 1e-3 || Math.abs(cur.y - next.y) > 1e-3);
    const withHome = homeChanged ? { ...settings, machineHome: next } : settings;
    const grid = migrateGrid(withHome, s.grbl[23]);
    if (!homeChanged && !grid) return;
    update((d) => ({ ...d, settings: { ...d.settings, ...(homeChanged ? { machineHome: next } : {}), grid: { ...d.settings.grid, ...grid } } }));
  }, [s.home, s.grbl, settings, update]);

  const [lastJog, setLastJog] = useState<{ dirs: Partial<Record<Axis, 1 | -1>>; axis?: Axis }>({ dirs: {} });
  useEffect(() => {
    // A program may have moved onto a switch: fall back to the homing side ($23).
    if (s.job.state === 'running') setLastJog({ dirs: {} });
  }, [s.job.state]);
  const jogInput = useMemo<JogGuardInput>(
    () => ({ state: s.status?.state, pins: s.status?.pins ?? '', alarm: s.alarm, lastJog: lastJog.dirs, lastAxis: lastJog.axis, homingMask: s.grbl[23] }),
    [s.status?.state, s.status?.pins, s.alarm, lastJog, s.grbl],
  );
  const jogCheck = useCallback((axis: Axis, dir: 1 | -1) => jogGuard(axis, dir, jogInput), [jogInput]);

  const recovery = useRef<{ cmd: string; stuck: boolean; reset: boolean; asked: boolean } | null>(null);
  const [limitsOff, setLimitsOff] = useState<string[]>([]);
  const live = useRef({ s, sendLines, realtime });
  live.current = { s, sendLines, realtime };
  const advance = useCallback((force = false) => {
    const r = recovery.current;
    const { s: st, sendLines: sl, realtime: rt } = live.current;
    if (!r) return;
    if (isCriticalAlarm(st.alarm)) {
      // Lines sent before the reboot banner are flushed by GRBL.
      if (!r.reset) {
        r.reset = true;
        rt('reset');
      }
      return;
    }
    if (r.stuck && !force && (st.grbl[21] === undefined || st.grbl[20] === undefined)) {
      if (!r.asked) {
        r.asked = true;
        sl(['$$']);
        setTimeout(() => recovery.current === r && advance(true), 3000);
      }
      return;
    }
    recovery.current = null;
    const { lines, restore } = recoveryLines(r.stuck, st.grbl);
    sl([...lines, r.cmd]);
    if (restore.length) setLimitsOff((o) => [...new Set([...o, ...restore])]);
  }, []);
  useEffect(() => advance(), [s.alarm, s.grbl, advance]);

  const jog = useCallback(
    (axis: Axis, dir: 1 | -1) => {
      const g = jogGuard(axis, dir, jogInput);
      if (!g.ok) return g.reason;
      const cmd = jogCommand({ [axis]: dir * step }, axis === 'z' ? data.settings.jog.feedZ : data.settings.jog.feedXY);
      if (!cmd) return null;
      const stuck = stuckAxes(jogInput);
      // Keep the direction that hit the switch, so "away" stays known until it is released.
      if (!stuck.includes(axis)) setLastJog((l) => ({ dirs: { ...l.dirs, [axis]: dir }, axis }));
      if (!g.recover) {
        sendLines([cmd]);
        return null;
      }
      recovery.current = { cmd, stuck: limitAxes(jogInput.pins).length > 0, reset: false, asked: false };
      advance();
      return null;
    },
    [jogInput, step, data.settings.jog.feedXY, data.settings.jog.feedZ, sendLines, advance],
  );

  const restoreLimits = useCallback(() => {
    if (limitsOff.length) sendLines(limitsOff);
    setLimitsOff([]);
  }, [limitsOff, sendLines]);
  const activeJob = s.job.state === 'running' || s.job.state === 'paused';
  useEffect(() => {
    if (!limitsOff.length || !s.status || recovery.current || activeJob) return;
    if (s.status.state === 'Idle' && limitAxes(s.status.pins).length === 0) restoreLimits();
  }, [limitsOff, s.status, activeJob, restoreLimits]);

  const value = useMemo<MachineApi>(() => {
    const { nextId: _n, ...rest } = s;
    return {
      ...rest,
      enabled: link.machine,
      send,
      sendLines,
      realtime,
      step,
      setStep: setPicked,
      cycleStep,
      runValues,
      setRunValues,
      jog,
      jogCheck,
      jogInput,
      limitsOff,
      restoreLimits,
    };
  }, [s, link.machine, send, sendLines, realtime, step, cycleStep, runValues, setRunValues, jog, jogCheck, jogInput, limitsOff, restoreLimits]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
