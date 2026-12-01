import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import {
  alarmCode,
  continuousJogCommand,
  homeFromGrblSettings,
  migrateGrid,
  isCriticalAlarm,
  jogCommand,
  parseGrblSettings,
  parseStatus,
  resolveOptions,
  withOption,
  type MachineOptions,
  type OptionKey,
  type ResolvedOptions,
  type Axis,
  type ClientMsg,
  type HubMsg,
  type JobInfo,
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
  /** GRBL boot banners seen (each soft reset prints one). */
  boots: number;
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
        else if (m.text.startsWith('Grbl ')) {
          next.alarm = undefined;
          next.boots = s.boots + 1;
        }
      }
      return next;
    }
    case 'status': {
      const st = parseStatus(m.raw, s.status?.wco);
      if (!st) return s;
      // A $H inside a program goes on to Run, not Idle.
      const homed = s.status?.state === 'Home' && st.state !== 'Home' && st.state !== 'Alarm';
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
  /** Jogs by the selected step; in alarm, clears it first. */
  jog: (axis: Axis, dir: 1 | -1) => void;
  /** Press of a jog key or button: one step, or in continuous mode a jog that runs until `jogStop`. */
  jogStart: (axis: Axis, dir: 1 | -1) => void;
  /** Release of a jog key or button: cancels a continuous jog. */
  jogStop: () => void;
  toggleJogMode: () => boolean;
  /** Soft reset when in alarm, then `$X`, then `then`. A switch still pressed re-triggers the alarm as it releases: clear again. */
  clearAlarm: (then?: string[]) => void;
  /** Project of the program chosen or launched last; its options sit between the global settings and the control overrides. */
  projectId: string | null;
  setProjectId: (id: string | null) => void;
  /** Control screen overrides, for this session only. */
  control: Partial<MachineOptions>;
  setControl: (key: OptionKey, value: boolean | undefined) => void;
  options: ResolvedOptions;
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
    boots: 0,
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
  const [projectId, setProjectId] = useState<string | null>(null);
  const [control, setControlState] = useState<Partial<MachineOptions>>({});
  const setControl = useCallback((key: OptionKey, value: boolean | undefined) => setControlState((c) => withOption(c, key, value)), []);
  const project = data.projects.find((p) => p.id === projectId) ?? null;
  const options = useMemo(() => resolveOptions(data.settings, project, control), [data.settings, project, control]);

  // GRBL ignores the spindle stop override until the hold is complete (Hold:0); the resume restores the spindle itself.
  const spindleHold = useRef(false);
  const pauseCtx = useRef({ options, job: s.job });
  pauseCtx.current = { options, job: s.job };
  const realtime = useCallback(
    (cmd: Realtime) => {
      if (cmd === 'hold') spindleHold.current = pauseCtx.current.options.values.pauseSpindle && pauseCtx.current.job.state === 'running';
      else if (cmd === 'resume' || cmd === 'reset') spindleHold.current = false;
      link.send({ t: 'realtime', cmd });
    },
    [link],
  );
  useEffect(() => {
    if (!spindleHold.current) return;
    if (s.job.state !== 'running' && s.job.state !== 'paused') spindleHold.current = false;
    else if (s.status?.state === 'Hold' && s.status.sub === 0) {
      spindleHold.current = false;
      link.send({ t: 'realtime', cmd: 'spindleStop' });
    }
  }, [s.status, s.job.state, link]);

  const askedBoot = useRef<number | null>(null);
  const idleJob = s.job.state === 'idle' || s.job.state === 'done' || s.job.state === 'error' || s.job.state === 'stopped';
  useEffect(() => {
    // Re-asked after each reboot: a `$$` sent during a critical alarm gets no answer.
    if (!s.connected) askedBoot.current = null;
    else if (s.status && idleJob && askedBoot.current !== s.boots && s.grbl[23] === undefined) {
      askedBoot.current = s.boots;
      sendLines(['$$']);
    }
  }, [s.connected, s.status, idleJob, s.grbl, s.boots, sendLines]);

  const settings = data.settings;
  useEffect(() => {
    const cur = settings.machineHome;
    const measured = s.home;
    const computed = cur?.measured ? undefined : homeFromGrblSettings(s.grbl);
    const next = measured ? { x: measured.x, y: measured.y, z: measured.z, measured: true } : computed ? { ...computed, measured: false } : cur;
    const differs = (a?: number, b?: number) => (a === undefined || b === undefined ? a !== b : Math.abs(a - b) > 1e-3);
    const homeChanged = !!next && (!cur || cur.measured !== next.measured || differs(cur.x, next.x) || differs(cur.y, next.y) || differs(cur.z, next.z));
    const withHome = homeChanged ? { ...settings, machineHome: next } : settings;
    const grid = migrateGrid(withHome, s.grbl[23]);
    if (!homeChanged && !grid) return;
    update((d) => ({ ...d, settings: { ...d.settings, ...(homeChanged ? { machineHome: next } : {}), grid: { ...d.settings.grid, ...grid } } }));
  }, [s.home, s.grbl, settings, update]);

  // Clear alarm as OpenBuilds does: soft reset (a limit alarm ignores every line until then), wait for the boot banner, then $X.
  const clearing = useRef<{ boot: number; then: string[] } | null>(null);
  const live = useRef({ s, sendLines, realtime });
  live.current = { s, sendLines, realtime };
  const clearAlarm = useCallback((then: string[] = []) => {
    const { s: st, sendLines: sl, realtime: rt } = live.current;
    if (st.status?.state === 'Alarm' || isCriticalAlarm(st.alarm)) {
      clearing.current = { boot: st.boots, then };
      rt('reset');
    } else sl(['$X', ...then]);
  }, []);
  useEffect(() => {
    const c = clearing.current;
    if (!c || s.boots === c.boot) return;
    clearing.current = null;
    sendLines(['$X', ...c.then]);
  }, [s.boots, sendLines]);

  const jog = useCallback(
    (axis: Axis, dir: 1 | -1) => {
      const cmd = jogCommand({ [axis]: dir * step }, axis === 'z' ? data.settings.jog.feedZ : data.settings.jog.feedXY);
      if (!cmd) return;
      const { s: st } = live.current;
      if (st.status?.state === 'Alarm' || isCriticalAlarm(st.alarm)) clearAlarm([cmd]);
      else sendLines([cmd]);
    },
    [step, data.settings.jog.feedXY, data.settings.jog.feedZ, sendLines, clearAlarm],
  );

  const jogging = useRef(false);
  const continuous = data.settings.jog.continuous;
  const jogStart = useCallback(
    (axis: Axis, dir: 1 | -1) => {
      if (!continuous) return jog(axis, dir);
      const { s: st } = live.current;
      if (jogging.current || !st.status) return;
      const cmd = continuousJogCommand(axis, dir, st.status.mpos, st.grbl, axis === 'z' ? data.settings.jog.feedZ : data.settings.jog.feedXY);
      if (!cmd) return;
      jogging.current = true;
      if (st.status.state === 'Alarm' || isCriticalAlarm(st.alarm)) clearAlarm([cmd]);
      else sendLines([cmd]);
    },
    [continuous, jog, data.settings.jog.feedXY, data.settings.jog.feedZ, sendLines, clearAlarm],
  );
  const jogStop = useCallback(() => {
    if (!jogging.current) return;
    jogging.current = false;
    realtime('jogCancel');
  }, [realtime]);
  const toggleJogMode = useCallback(() => {
    jogStop();
    update((d) => ({ ...d, settings: { ...d.settings, jog: { ...d.settings.jog, continuous: !d.settings.jog.continuous } } }));
    return !continuous;
  }, [jogStop, update, continuous]);
  useEffect(() => {
    window.addEventListener('blur', jogStop);
    return () => window.removeEventListener('blur', jogStop);
  }, [jogStop]);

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
      jogStart,
      jogStop,
      toggleJogMode,
      clearAlarm,
      projectId,
      setProjectId,
      control,
      setControl,
      options,
    };
  }, [s, link.machine, send, sendLines, realtime, step, cycleStep, runValues, setRunValues, jog, jogStart, jogStop, toggleJogMode, clearAlarm, projectId, control, setControl, options]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
