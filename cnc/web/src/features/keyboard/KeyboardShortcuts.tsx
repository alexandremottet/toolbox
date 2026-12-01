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
  formatNumber,
  paramValues,
  matchBinding,
  stepGcode,
  workOriginFromGrid,
  type CncData,
  type KeyAction,
  type KeyBinding,
  type Project,
  type Template,
  type TemplateParam,
} from '@toolbox/cnc-core';
import { useData } from '../../shared/data';
import { programRefs, useNc } from '../../shared/nc';
import { isKeyCapturing, runBlocker, useMachine, useRunAction } from '../../shared/machine';
import { buildStepRun, StepRunOverlay, type StepRun } from './StepRun';

const CONFIRM_MS = 5000;
const HUD_MS = 900;
const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock']);

const editable = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
};

const lineCount = (gcode: string) => (gcode === '' ? 0 : gcode.replace(/\n$/, '').split('\n').length);

interface Pending {
  binding: KeyBinding;
  at: number;
}

/** Param entry opened by a runTemplate binding: one param at a time, then a summary. */
interface Entry {
  binding: KeyBinding;
  template: Template;
  where: string;
  params: TemplateParam[];
  vals: Record<string, number>;
  idx: number;
  buf: string;
  stage: 'input' | 'summary';
  /** run = one job; step = block by block. */
  mode: 'run' | 'step';
  error?: string;
}

/** Arrow-key list (templates, projects); `pick` gets the chosen index. */
interface Picker {
  title: string;
  items: { id: string; label: string; sub: string }[];
  idx: number;
  pick: (idx: number) => void;
}

/** Grid origin wizard: hole X, hole Y, then fixture (0 = none, k = fixtures[k-1]). */
interface GridEntry {
  stage: 'x' | 'y' | 'fixture';
  i: number;
  j: number;
  fix: number;
  buf: string;
  error?: string;
}

const inRange = (p: TemplateParam, n: number) => (p.min === undefined || n >= p.min) && (p.max === undefined || n <= p.max);

/** Global keyboard shortcuts: executes bound actions, HUD feedback and big confirmation overlay. */
export function KeyboardShortcuts() {
  const m = useMachine();
  const { data } = useData();
  const { files } = useNc();
  const env: ActionEnv = useMemo(() => ({ data, programs: programRefs(files), options: m.options.values }), [data, files, m.options.values]);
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
      const idx = Math.max(0, list.items.findIndex((c) => c.id === lastChoice.current.get(b.id)));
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

    const launch = (en: Entry) => {
      const { m, data } = live.current;
      const r = compile(en.template.graph, data.settings, { params: en.params, values: en.vals });
      if (r.errors.length) return 'Erreurs de compilation : lancement refusé';
      const blocked = runBlocker(m);
      if (blocked) return blocked;
      m.setRunValues(en.template.id, en.vals);
      m.send({ t: 'job.start', name: en.template.name, gcode: r.gcode });
      say(`Lancement : ${en.template.name}`);
      return null;
    };

    const onEntryKey = (e: KeyboardEvent, en: Entry) => {
      const { data } = live.current;
      if (e.key === 'Escape') return setEntry(null);
      if (en.stage === 'summary') {
        if (e.repeat) return;
        if (e.key === 'Enter' || matchBinding(data.settings.keymap, e)?.id === en.binding.id) {
          if (en.mode === 'step') {
            const r = buildStepRun(en.template, en.where, data.settings, en.params, en.vals);
            if (typeof r === 'string') return setEntry({ ...en, error: r });
            live.current.m.setRunValues(en.template.id, en.vals);
            setEntry(null);
            return setStep(r);
          }
          const err = launch(en);
          return setEntry(err ? { ...en, error: err } : null);
        }
        if ((e.key === 'Backspace' || e.key === 'ArrowUp') && en.params.length > 0) return setEntry({ ...en, stage: 'input', idx: en.params.length - 1, buf: '', error: undefined });
        return;
      }
      const go = (idx: number) => setEntry({ ...en, idx: (idx + en.params.length) % en.params.length, buf: '', error: undefined });
      const p = en.params[en.idx]!;
      if (/^[0-9]$/.test(e.key)) return setEntry({ ...en, buf: en.buf + e.key, error: undefined });
      if (e.key === 'Backspace') return setEntry({ ...en, buf: en.buf.slice(0, -1), error: undefined });
      if (e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey)) return go(en.idx + 1);
      if (e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey)) return go(en.idx - 1);
      if (e.key === 'Enter') {
        if (e.repeat) return;
        let vals = en.vals;
        if (en.buf !== '') {
          const n = Number(en.buf);
          if (!Number.isFinite(n)) return setEntry({ ...en, error: 'Valeur invalide' });
          if (!inRange(p, n)) return setEntry({ ...en, error: `Hors plage (${p.min ?? '…'} à ${p.max ?? '…'})` });
          vals = { ...vals, [p.key]: n };
        }
        const last = en.idx >= en.params.length - 1;
        setEntry({ ...en, vals, buf: '', error: undefined, idx: last ? en.idx : en.idx + 1, stage: last ? 'summary' : 'input' });
      }
    };

    const applyGrid = async (g: GridEntry) => {
      const { data, exec } = live.current;
      const fixtureId = data.settings.fixtures[g.fix - 1]?.id ?? null;
      const r = await exec({ kind: 'gridHole', i: g.i, j: g.j, fixtureId, mode: 'both' });
      if (!r.ok) return r.text;
      lastGrid.current = { i: g.i, j: g.j, fixtureId };
      say(`Origine trou ${g.i}·${g.j} — déplacement`);
      return null;
    };

    const onGridKey = (e: KeyboardEvent, g: GridEntry) => {
      const { data } = live.current;
      if (e.key === 'Escape') return setGrid(null);
      if (g.stage === 'fixture') {
        const n = data.settings.fixtures.length + 1;
        if (e.key === 'ArrowDown') return setGrid({ ...g, fix: (g.fix + 1) % n, error: undefined });
        if (e.key === 'ArrowUp') return setGrid({ ...g, fix: (g.fix - 1 + n) % n, error: undefined });
        if (e.key === 'Backspace') return setGrid({ ...g, stage: 'y', buf: '', error: undefined });
        if (e.key === 'Enter' && !e.repeat) {
          return void applyGrid(g).then((err) => setGrid(err ? { ...g, error: err } : null));
        }
        return;
      }
      if (/^[0-9]$/.test(e.key)) return setGrid({ ...g, buf: g.buf + e.key, error: undefined });
      if (e.key === 'Backspace') {
        if (g.buf !== '') return setGrid({ ...g, buf: g.buf.slice(0, -1), error: undefined });
        if (g.stage === 'y') return setGrid({ ...g, stage: 'x', error: undefined });
        return;
      }
      if (e.key === 'Enter' && !e.repeat) {
        const v = g.buf === '' ? (g.stage === 'x' ? g.i : g.j) : Number(g.buf);
        return setGrid(g.stage === 'x' ? { ...g, i: v, stage: 'y', buf: '', error: undefined } : { ...g, j: v, stage: 'fixture', buf: '', error: undefined });
      }
    };

    /** Param entry for a template; with no params it opens straight on the summary. */
    const openEntry = (binding: KeyBinding, template: Template, where: string, mode: Entry['mode'] = 'run') => {
      const { m } = live.current;
      const vals = paramValues(template.params, m.runValues[template.id]);
      setEntry({ binding, template, where, params: template.params, vals, idx: 0, buf: '', stage: template.params.length ? 'input' : 'summary', mode });
    };

    const onPickerKey = (e: KeyboardEvent, p: Picker) => {
      if (e.key === 'Escape') return setPicker(null);
      const n = p.items.length;
      if (e.key === 'ArrowDown') return setPicker({ ...p, idx: (p.idx + 1) % n });
      if (e.key === 'ArrowUp') return setPicker({ ...p, idx: (p.idx - 1 + n) % n });
      if (e.key === 'Enter' && !e.repeat) {
        setPicker(null);
        p.pick(p.idx);
      }
    };

    const pickProject = (b: KeyBinding, data: CncData) => {
      if (!data.projects.length) return say('Aucun projet');
      const chooseTemplate = (project: Project) => {
        if (!project.templates.length) return say('Projet sans modèle');
        if (project.templates.length === 1) return openEntry(b, project.templates[0]!, project.name, 'step');
        setPicker({
          title: `Modèle de « ${project.name} »`,
          items: project.templates.map((t) => ({ id: t.id, label: t.name, sub: `${t.graph.nodes.length} blocs` })),
          idx: 0,
          pick: (k) => openEntry(b, project.templates[k]!, project.name, 'step'),
        });
      };
      setPicker({
        title: 'Projet pas à pas',
        items: data.projects.map((p) => ({ id: p.id, label: p.name, sub: `${p.templates.length} modèle${p.templates.length > 1 ? 's' : ''}` })),
        idx: 0,
        pick: (k) => chooseTemplate(data.projects[k]!),
      });
    };

    const onStepKey = (e: KeyboardEvent, r: StepRun) => {
      const { m, data } = live.current;
      const b = matchBinding(data.settings.keymap, e);
      if (e.key === 'Escape' || b?.action.kind === 'stop') {
        if (r.phase === 'running') {
          m.send({ t: 'job.stop' });
          return say('Arrêt du programme');
        }
        return leaveStep();
      }
      if (b?.action.kind === 'holdResume') return run(b.action);
      if (e.key !== 'Enter' || e.repeat) return;
      if (r.phase === 'done') return setStep(null);
      if (r.phase !== 'ready') return;
      const step = r.steps[r.idx]!;
      if (!step.lines.length) return setStep({ ...r, idx: r.idx + 1, error: undefined });
      const blocked = runBlocker(m);
      if (blocked) return setStep({ ...r, error: blocked });
      const jobName = `${r.template.name} · ${r.idx + 1}/${r.steps.length} ${step.title}`;
      setStep({ ...r, phase: 'running', jobName, before: m.job, error: undefined });
      m.send({ t: 'job.start', name: jobName, gcode: stepGcode(step) });
    };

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
      const b = matchBinding(data.settings.keymap, e);
      if (!b) return;
      e.preventDefault();
      if (e.repeat) return;
      if (b.action.kind === 'stepProject') return ready(b.action) && pickProject(b, data);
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
    () => (pending ? { title: describeAction(pending.binding.action, data, m.step), details: actionDetails(pending.binding.action, env, m.step), combo: comboLabel(pending.binding) } : null),
    [pending, data, env, m.step],
  );

  const summary = useMemo(() => {
    if (!entry || entry.stage !== 'summary') return null;
    const r = compile(entry.template.graph, data.settings, { params: entry.params, values: entry.vals });
    return { lines: lineCount(r.gcode), errors: r.errors };
  }, [entry, data.settings]);

  const gridPos = grid ? workOriginFromGrid(data.settings, { i: grid.stage === 'x' && grid.buf !== '' ? Number(grid.buf) : grid.i, j: grid.stage === 'y' && grid.buf !== '' ? Number(grid.buf) : grid.j, fixtureId: data.settings.fixtures[grid.fix - 1]?.id ?? null }) : null;

  const resumeKey = data.settings.keymap.find((b) => b.action.kind === 'holdResume');
  const stopKey = data.settings.keymap.find((b) => b.action.kind === 'stop');

  if (!m.enabled) return null;
  return (
    <>
      {stepRun && <StepRunOverlay run={stepRun} job={m.job} onClose={leaveStep} />}
      {picker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setPicker(null)} data-testid="picker-overlay">
          <div role="dialog" aria-label={picker.title} className="panel w-full max-w-2xl border-2 border-c-accent p-8" onClick={(e) => e.stopPropagation()}>
            <p className="text-center text-3xl font-bold">{picker.title}</p>
            <ul className="mt-6 flex max-h-[60vh] flex-col gap-1 overflow-y-auto" role="listbox" aria-label={picker.title}>
              {picker.items.map((it, k) => {
                const sel = k === picker.idx;
                return (
                  <li
                    key={it.id}
                    role="option"
                    aria-selected={sel}
                    ref={sel ? (el) => el?.scrollIntoView?.({ block: 'nearest' }) : undefined}
                    className={`flex items-baseline gap-3 border-l-4 px-3 py-1.5 ${sel ? 'border-l-c-accent bg-c-hl-soft font-bold' : 'border-l-transparent text-c-muted'}`}
                  >
                    <span className="min-w-0 flex-1 truncate text-xl">{it.label}</span>
                    <span className="text-sm">{it.sub}</span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-6 text-center text-lg text-c-muted">↑/↓ : choisir · Entrée : valider · Échap : annuler</p>
          </div>
        </div>
      )}
      {grid && gridPos && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setGrid(null)} data-testid="grid-overlay">
          <div role="dialog" aria-label="Origine depuis la grille" className="panel w-full max-w-2xl border-2 border-c-accent p-8" onClick={(e) => e.stopPropagation()}>
            <p className="text-center text-3xl font-bold">Origine depuis la grille</p>
            <ul className="mt-6 flex flex-col gap-2">
              {(['x', 'y'] as const).map((st) => {
                const active = grid.stage === st;
                const val = st === 'x' ? grid.i : grid.j;
                return (
                  <li key={st} className={`flex items-baseline gap-3 border-l-4 px-3 py-2 ${active ? 'border-l-c-accent bg-c-hl-soft' : 'border-l-transparent'}`} aria-current={active}>
                    <span className="flex-1 text-xl">Trou {st.toUpperCase()}</span>
                    <span className={`min-w-28 text-right font-mono text-3xl tabular-nums ${active ? '' : 'text-c-muted'}`} data-testid={active ? 'grid-active' : undefined}>
                      {active && grid.buf !== '' ? grid.buf : val}
                      {active && <span className="cnc-caret">▏</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
            {grid.stage === 'fixture' && (
              <ul className="mt-4 flex flex-col gap-1" aria-label="Équerre" role="listbox">
                {[{ id: '', name: 'Sans équerre' }, ...data.settings.fixtures].map((f, k) => {
                  const sel = k === grid.fix;
                  return (
                    <li key={f.id} role="option" aria-selected={sel} className={`border-l-4 px-3 py-1.5 text-xl ${sel ? 'border-l-c-accent bg-c-hl-soft font-bold' : 'border-l-transparent text-c-muted'}`}>
                      {f.name}
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-4 text-center font-mono text-base text-c-muted" data-testid="grid-overlay-pos">
              MPos X{formatNumber(gridPos.x)} Y{formatNumber(gridPos.y)}
            </p>
            {grid.error && (
              <p role="alert" className="mt-3 text-lg text-c-alarm">
                {grid.error}
              </p>
            )}
            <p className="mt-6 text-center text-lg text-c-muted">
              {grid.stage === 'fixture' ? '↑/↓ : choisir l’équerre · Entrée : définir l’origine et y aller' : 'Chiffres 0-9 · Entrée : valider'} · Retour : étape précédente · Échap : annuler
            </p>
          </div>
        </div>
      )}
      {entry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setEntry(null)} data-testid="entry-overlay">
          <div role="dialog" aria-label="Saisie des paramètres" className="panel w-full max-w-2xl border-2 border-c-accent p-8" onClick={(e) => e.stopPropagation()}>
            <p className="text-center text-3xl font-bold">
              Lancer « {entry.template.name} » — {entry.where}
            </p>
            <ul className="mt-6 flex flex-col gap-2">
              {entry.params.map((p, i) => {
                const active = entry.stage === 'input' && i === entry.idx;
                return (
                  <li key={p.key} className={`flex items-baseline gap-3 border-l-4 px-3 py-2 ${active ? 'border-l-c-accent bg-c-hl-soft' : 'border-l-transparent'}`} aria-current={active}>
                    <span className="min-w-0 flex-1 truncate text-xl">
                      {p.label}
                      {(p.min !== undefined || p.max !== undefined) && (
                        <span className="ml-2 text-sm text-c-muted">
                          ({p.min ?? '…'} à {p.max ?? '…'})
                        </span>
                      )}
                    </span>
                    <span className={`min-w-28 text-right font-mono text-3xl tabular-nums ${active ? '' : 'text-c-muted'}`} data-testid={active ? 'entry-active' : undefined}>
                      {active && entry.buf !== '' ? entry.buf : (entry.vals[p.key] ?? p.default)}
                      {active && <span className="cnc-caret">▏</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
            {entry.error && (
              <p role="alert" className="mt-3 text-lg text-c-alarm">
                {entry.error}
              </p>
            )}
            {entry.stage === 'input' ? (
              <p className="mt-6 text-center text-lg text-c-muted">Chiffres 0-9 · Entrée : valider et passer au suivant · ↑/↓ : changer de paramètre · Échap : annuler</p>
            ) : (
              <div className="mt-6 text-center">
                <p className="font-mono text-base text-c-muted">{summary?.lines ?? 0} lignes de G-code</p>
                {summary?.errors.map((i, k) => (
                  <p key={k} className="text-base text-c-alarm">
                    Erreur : {i.message}
                  </p>
                ))}
                <p className="mt-3 text-xl">
                  Entrée ou <kbd className="border border-c-line bg-c-raised px-2 py-0.5 font-mono font-bold">{comboLabel(entry.binding)}</kbd> {entry.mode === 'step' ? 'pour commencer le pas à pas' : 'pour lancer'} · Échap pour annuler
                </p>
              </div>
            )}
          </div>
        </div>
      )}
      {body && pending && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setPending(null)} data-testid="confirm-overlay">
          <div role="alertdialog" aria-label="Confirmation du raccourci" className="panel w-full max-w-2xl border-2 border-c-accent p-8 text-center shadow-2xl">
            <p className="text-3xl font-bold">{body.title}</p>
            <p className="mt-3 break-words font-mono text-base text-c-muted">{body.details}</p>
            <p className="mt-6 text-xl">
              Appuyez encore sur <kbd className="border border-c-line bg-c-raised px-2 py-0.5 font-mono font-bold">{body.combo}</kbd> pour confirmer · Échap pour annuler
            </p>
            <div className="mt-6 h-2 overflow-hidden bg-c-hover" aria-hidden>
              <div key={pending.at} className="cnc-countdown h-full bg-c-accent" style={{ animationDuration: `${CONFIRM_MS}ms` }} />
            </div>
          </div>
        </div>
      )}
      {programPause && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" data-testid="pause-overlay">
          <div role="alertdialog" aria-label="Programme en pause" className="panel w-full max-w-2xl border-2 border-c-accent p-8 text-center shadow-2xl">
            <p className="text-3xl font-bold">{programPause.message || 'Programme en pause'}</p>
            <p className="mt-6 text-xl">
              Entrée{resumeKey ? (
                <>
                  {' '}ou <kbd className="border border-c-line bg-c-raised px-2 py-0.5 font-mono font-bold">{comboLabel(resumeKey)}</kbd>
                </>
              ) : null}{' '}
              pour continuer{stopKey ? (
                <>
                  {' '}· <kbd className="border border-c-line bg-c-raised px-2 py-0.5 font-mono font-bold">{comboLabel(stopKey)}</kbd> pour arrêter
                </>
              ) : null}
            </p>
          </div>
        </div>
      )}
      {hud && (
        <div className="pointer-events-none fixed inset-x-0 bottom-12 z-40 flex justify-center" aria-live="polite">
          <div key={hud.n} className="cnc-hud border border-c-line bg-c-screen px-4 py-2 font-mono text-lg text-c-screen-fg" data-testid="hud">
            {hud.text}
          </div>
        </div>
      )}
    </>
  );
}
