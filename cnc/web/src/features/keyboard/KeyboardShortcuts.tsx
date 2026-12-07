import { useEffect, useMemo, useRef, useState } from 'react';
import {
  actionChoices,
  actionDetails,
  keyActionSpec,
  type ActionEnv,
  compile,
  comboLabel,
  describeAction,
  findTemplate,
  templateGroup,
  paramValues,
  matchBinding,
  workOriginFromGrid,
  type KeyAction,
  type KeyBinding,
  type Template,
} from '@toolbox/cnc-core';
import { useData } from '../../shared/data';
import { programRefs, useNc, useNcIncludes } from '../../shared/nc';
import { isKeyCapturing, useMachine, useRunAction } from '../../shared/machine';
import { StepRunOverlay, type StepRun } from './StepRun';
import { CONFIRM_MS, HUD_MS, MODIFIERS, editable, lineCount, type Entry, type GridEntry, type Pending, type Picker } from './model';
import { PickerOverlay } from './PickerOverlay';
import { GridOverlay } from './GridOverlay';
import { EntryOverlay } from './EntryOverlay';
import { ConfirmOverlay } from './ConfirmOverlay';
import { PauseOverlay } from './PauseOverlay';
import { Hud } from './Hud';
import type { KeyCtx } from './ctx';
import { useEscapeCancel } from './escape';
import { entryKeyHandler } from './entryKeys';
import { gridKeyHandler } from './gridKeys';
import { pickerKeyHandler, pickProject } from './pickerKeys';
import { stepKeyHandler } from './stepKeys';


/** Global keyboard shortcuts: executes bound actions, HUD feedback and big confirmation overlay. */
export function KeyboardShortcuts() {
  const m = useMachine();
  const { data } = useData();
  const { files } = useNc();
  const includes = useNcIncludes();
  const env: ActionEnv = useMemo(
    () => ({ data, programs: programRefs(files), options: m.options.values, files: includes }),
    [data, files, m.options.values, includes],
  );
  const exec = useRunAction();
  const lastChoice = useRef(new Map<string, string>());
  const [hud, setHud] = useState<{ text: string; n: number } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [entry, setEntryState] = useState<Entry | null>(null);
  const [grid, setGridState] = useState<GridEntry | null>(null);
  const [picker, setPickerState] = useState<Picker | null>(null);
  const [stepRun, setStepState] = useState<StepRun | null>(null);
  const lastGrid = useRef<{ i: number; j: number; fixtureId: string | null } | null>(null);
  const jobStartLine = useRef(-1);
  const jobActive = m.job.state === 'running' || m.job.state === 'paused';
  useEffect(() => {
    if (jobActive) jobStartLine.current = live.current.m.lines.at(-1)?.id ?? -1;
  }, [jobActive, m.job.name]);
  const programPause = useMemo(() => {
    if (!jobActive || m.status?.state !== 'Hold') return null;
    let message = '';
    for (let k = m.lines.length - 1; k >= 0 && m.lines[k]!.id > jobStartLine.current; k--) {
      const hit = m.lines[k]!.dir === 'rx' ? /^\[MSG:(.*)\]$/.exec(m.lines[k]!.text) : null;
      if (hit) {
        message = hit[1]!.trim();
        break;
      }
    }
    return { message };
  }, [jobActive, m.status?.state, m.lines]);
  const live = useRef({ m, data, env, exec, pending, entry, grid, picker, stepRun, programPause });
  live.current = { m, data, env, exec, pending, entry, grid, picker, stepRun, programPause };
  const setStep = (r: StepRun | null) => {
    live.current.stepRun = r;
    setStepState(r);
  };
  /** Leaves a step run between blocks; never leaves the spindle turning. */
  const leaveStep = () => {
    const { stepRun: r, m } = live.current;
    if (!r || r.phase === 'running') return;
    if (r.phase === 'ready' && r.idx > 0 && m.up && m.connected) m.sendLines(['M5']);
    setStep(null);
  };
  const setEntry = (e: Entry | null) => {
    live.current.entry = e;
    setEntryState(e);
  };
  const setPicker = (p: Picker | null) => {
    live.current.picker = p;
    setPickerState(p);
  };
  const setGrid = (g: GridEntry | null) => {
    live.current.grid = g;
    setGridState(g);
  };

  const say = (text: string) => setHud((h) => ({ text, n: (h?.n ?? 0) + 1 }));
  const escapeCancel = useEscapeCancel(live, say);

  useEffect(() => {
    if (!hud) return;
    const t = setTimeout(() => setHud(null), HUD_MS);
    return () => clearTimeout(t);
  }, [hud]);

  useEffect(() => {
    if (!pending) return;
    const t = setTimeout(() => setPending(null), CONFIRM_MS);
    return () => clearTimeout(t);
  }, [pending]);

  useEffect(() => {
    if (!m.enabled) return;
    const run = (a: KeyAction) => {
      const { m, data, exec } = live.current;
      if (a.kind === 'gridOrigin') {
        if (!(m.up && m.connected)) return say('Machine non connectée');
        const base = data.settings.grid.indexBase;
        const last = lastGrid.current;
        const fix = last?.fixtureId ? data.settings.fixtures.findIndex((f) => f.id === last.fixtureId) + 1 : 0;
        return setGrid({ stage: 'x', i: last?.i ?? base, j: last?.j ?? base, fix, buf: '' });
      }
      void exec(a).then((r) => r.text && say(r.text));
    };

    /** False (and said) when the action needs the machine and it is not connected. */
    const ready = (a: KeyAction) => {
      const { m } = live.current;
      if (keyActionSpec(a.kind).needs !== 'machine' || (m.up && m.connected)) return true;
      say('Machine non connectée');
      return false;
    };

    /** Runs what was picked in a list: templates go through param entry, programs through the confirmation. */
    const dispatch = (b: KeyBinding, a: KeyAction) => {
      const { data } = live.current;
      if (a.kind === 'runTemplate') {
        const t = findTemplate(data, a.projectId, a.templateId, a.scope);
        return t ? openEntry(b, t.template, templateGroup(t)) : say('Modèle introuvable');
      }
      if (a.kind === 'runProgram') return setPending({ binding: { ...b, action: a }, at: Date.now() });
      run(a);
    };

    const openList = (b: KeyBinding) => {
      const list = actionChoices(b.action, live.current.env);
      if (!list) return false;
      if (!ready(b.action)) return true;
      if (!list.items.length) {
        say(list.empty);
        return true;
      }
      const idx = Math.max(
        0,
        list.items.findIndex((c) => c.id === lastChoice.current.get(b.id)),
      );
      setPicker({
        title: list.title,
        items: list.items.map(({ id, label, sub }) => ({ id, label, sub })),
        idx,
        pick: (k) => {
          const c = list.items[k]!;
          lastChoice.current.set(b.id, c.id);
          dispatch(b, c.action);
        },
      });
      return true;
    };
    /** Param entry for a template; with no params it opens straight on the summary. */
    const openEntry = (binding: KeyBinding, template: Template, where: string, mode: Entry['mode'] = 'run') => {
      const { m } = live.current;
      const vals = paramValues(template.params, m.runValues[template.id]);
      setEntry({
        binding,
        template,
        where,
        params: template.params,
        vals,
        idx: 0,
        buf: '',
        stage: template.params.length ? 'input' : 'summary',
        mode,
      });
    };

    const ctx: KeyCtx = { live, say, setEntry, setGrid, setPicker, setStep, setPending, run, openEntry, leaveStep };
    const onEntryKey = entryKeyHandler(ctx);
    const onGridKey = gridKeyHandler(ctx, lastGrid);
    const onPickerKey = pickerKeyHandler(ctx);
    const onStepKey = stepKeyHandler(ctx);

    const onKey = (e: KeyboardEvent) => {
      if (editable(e.target) || isKeyCapturing()) return;
      const { data, pending, entry, grid, picker, stepRun, programPause } = live.current;
      if (programPause && e.key === 'Enter') {
        e.preventDefault();
        if (!e.repeat) live.current.m.realtime('resume');
        return;
      }
      if (stepRun) {
        if (MODIFIERS.has(e.key)) return;
        e.preventDefault();
        return onStepKey(e, stepRun);
      }
      if (picker) {
        if (MODIFIERS.has(e.key)) return;
        e.preventDefault();
        return onPickerKey(e, picker);
      }
      if (grid) {
        if (MODIFIERS.has(e.key)) return;
        e.preventDefault();
        return onGridKey(e, grid);
      }
      if (entry) {
        if (MODIFIERS.has(e.key)) return;
        e.preventDefault();
        return onEntryKey(e, entry);
      }
      if (pending) {
        if (MODIFIERS.has(e.key)) return;
        e.preventDefault();
        if (e.repeat) return;
        const b = e.key === 'Escape' ? undefined : matchBinding(data.settings.keymap, e);
        setPending(null);
        if (b && b.id === pending.binding.id) run(pending.binding.action);
        return;
      }
      if (e.code === 'Escape' && escapeCancel(e)) return;
      const b = matchBinding(data.settings.keymap, e);
      if (!b) return;
      e.preventDefault();
      if (e.repeat) return;
      if (b.action.kind === 'stepProject') return ready(b.action) && pickProject(ctx, b, data);
      if (openList(b)) return;
      if (b.action.kind === 'runTemplate') {
        const t = findTemplate(data, b.action.projectId, b.action.templateId, b.action.scope);
        if (t && t.template.params.length > 0) {
          const { m } = live.current;
          if (!(m.up && m.connected)) return say('Machine non connectée');
          return openEntry(b, t.template, templateGroup(t));
        }
      }
      if (b.confirm) setPending({ binding: b, at: Date.now() });
      else run(b.action);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const { m, data } = live.current;
      if (data.settings.jog.continuous && data.settings.keymap.some((b) => b.code === e.code && b.action.kind === 'jog')) m.jogStop();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [m.enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  // A step is over when its own job (not the snapshot before it) reports done; the next one waits for Enter.
  useEffect(() => {
    const r = live.current.stepRun;
    if (!r || r.phase !== 'running' || m.job === r.before || m.job.name !== r.jobName) return;
    if (m.job.state === 'done') {
      const idx = r.idx + 1;
      setStep({ ...r, idx, phase: idx >= r.steps.length ? 'done' : 'ready', jobName: undefined, before: undefined });
    } else if (m.job.state === 'error' || m.job.state === 'stopped') {
      setStep({ ...r, phase: 'error', error: m.job.state === 'stopped' ? 'Programme arrêté' : `Erreur : ${m.job.error ?? 'inconnue'}` });
    }
  }, [m.job]); // eslint-disable-line react-hooks/exhaustive-deps

  const body = useMemo(
    () =>
      pending
        ? {
            title: describeAction(pending.binding.action, data, m.step),
            details: actionDetails(pending.binding.action, env, m.step),
            combo: comboLabel(pending.binding),
          }
        : null,
    [pending, data, env, m.step],
  );

  const summary = useMemo(() => {
    if (!entry || entry.stage !== 'summary') return null;
    const r = compile(entry.template.graph, data.settings, { params: entry.params, values: entry.vals, files: includes });
    return { lines: lineCount(r.gcode), errors: r.errors };
  }, [entry, data.settings, includes]);

  const gridPos = grid
    ? workOriginFromGrid(data.settings, {
        i: grid.stage === 'x' && grid.buf !== '' ? Number(grid.buf) : grid.i,
        j: grid.stage === 'y' && grid.buf !== '' ? Number(grid.buf) : grid.j,
        fixtureId: data.settings.fixtures[grid.fix - 1]?.id ?? null,
      })
    : null;

  const resumeKey = data.settings.keymap.find((b) => b.action.kind === 'holdResume');
  const stopKey = data.settings.keymap.find((b) => b.action.kind === 'stop');

  if (!m.enabled) return null;
  return (
    <>
      {stepRun && <StepRunOverlay run={stepRun} job={m.job} onClose={leaveStep} />}
      {picker && <PickerOverlay picker={picker} onClose={() => setPicker(null)} />}
      {grid && gridPos && <GridOverlay grid={grid} gridPos={gridPos} fixtures={data.settings.fixtures} onClose={() => setGrid(null)} />}
      {entry && <EntryOverlay entry={entry} summary={summary} onClose={() => setEntry(null)} />}
      {body && pending && <ConfirmOverlay body={body} pending={pending} onClose={() => setPending(null)} />}
      {programPause && <PauseOverlay programPause={programPause} resumeKey={resumeKey} stopKey={stopKey} />}
      {hud && <Hud hud={hud} />}
    </>
  );
}