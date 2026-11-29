import { useEffect, useMemo, useRef, useState } from 'react';
import {
  compile,
  comboLabel,
  describeAction,
  findTemplate,
  paramValues,
  homeCommands,
  jogCommand,
  matchBinding,
  probeZCommands,
  unlockCommands,
  zeroHereCommands,
  type CncData,
  type KeyAction,
  type KeyBinding,
  type Template,
  type TemplateParam,
} from '@toolbox/cnc-core';
import { useData } from '../../shared/data';
import { isHeld, isKeyCapturing, useMachine, useMachineActions } from '../../shared/machine';

const CONFIRM_MS = 5000;
const HUD_MS = 900;
const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock']);

const editable = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
};

const sign = (d: 1 | -1) => (d > 0 ? '+' : '−');

const whereOf = (project: { name: string } | null) => (project ? project.name : 'Bibliothèque');
const lineCount = (gcode: string) => (gcode === '' ? 0 : gcode.replace(/\n$/, '').split('\n').length);

/** Details shown in the confirmation overlay. */
function detailsOf(a: KeyAction, data: CncData, step: number): string {
  const { jog, probe } = data.settings;
  switch (a.kind) {
    case 'runTemplate': {
      const t = findTemplate(data, a.projectId, a.templateId);
      if (!t) return 'Modèle introuvable';
      const r = compile(t.template.graph, data.settings, { params: t.template.params });
      return `Modèle « ${t.template.name} » · ${t.project ? `projet « ${t.project.name} »` : 'Bibliothèque'} · ${lineCount(r.gcode)} lignes de G-code${r.errors.length ? ` · ${r.errors.length} erreur(s)` : ''}`;
    }
    case 'jog':
      return jogCommand({ [a.axis]: a.dir * step }, a.axis === 'z' ? jog.feedZ : jog.feedXY);
    case 'home':
      return homeCommands().join(' ; ');
    case 'unlock':
      return unlockCommands().join(' ; ');
    case 'probe':
      return probeZCommands(probe).join(' ; ');
    case 'zero':
      return zeroHereCommands(a.axes).join(' ; ');
    case 'stop':
      return 'Arrête le programme, ou annule le jog en cours';
    case 'holdResume':
      return 'Pause si le programme tourne, reprise sinon';
    case 'step':
      return 'Change le pas de jog';
  }
}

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
  error?: string;
}

const inRange = (p: TemplateParam, n: number) => (p.min === undefined || n >= p.min) && (p.max === undefined || n <= p.max);

/** Global keyboard shortcuts: executes bound actions, HUD feedback and big confirmation overlay. */
export function KeyboardShortcuts() {
  const m = useMachine();
  const { data } = useData();
  const act = useMachineActions();
  const [hud, setHud] = useState<{ text: string; n: number } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [entry, setEntryState] = useState<Entry | null>(null);
  const live = useRef({ m, data, act, pending, entry });
  live.current = { m, data, act, pending, entry };
  const setEntry = (e: Entry | null) => {
    live.current.entry = e;
    setEntryState(e);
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
      const { m, data, act } = live.current;
      const can = m.up && m.connected;
      const running = m.job.state === 'running';
      const active = running || m.job.state === 'paused';
      const needs = () => {
        if (can) return false;
        say('Machine non connectée');
        return true;
      };
      switch (a.kind) {
        case 'jog':
          if (needs()) return;
          act.jog(a.axis, a.dir);
          return say(`${a.axis.toUpperCase()}${sign(a.dir)} ${m.step} mm`);
        case 'step':
          return say(`Pas : ${m.cycleStep(a.dir)} mm`);
        case 'home':
          if (needs()) return;
          act.home();
          return say('Origine machine ($H)');
        case 'unlock':
          if (needs()) return;
          act.unlock();
          return say('Déverrouillage ($X)');
        case 'probe':
          if (needs()) return;
          act.probe();
          return say('Palpage Z');
        case 'zero':
          if (needs()) return;
          act.zero(a.axes);
          return say(`Zéro ${a.axes.map((x) => x.toUpperCase()).join('')}`);
        case 'holdResume':
          if (!m.up) return say('Liaison perdue');
          if (isHeld(m)) {
            m.realtime('resume');
            return say('Reprise');
          }
          if (running) {
            m.realtime('hold');
            return say('Pause');
          }
          return say('Rien à mettre en pause');
        case 'stop':
          if (!m.up) return say('Liaison perdue');
          if (active) {
            m.send({ t: 'job.stop' });
            return say('Arrêt du programme');
          }
          m.realtime('jogCancel');
          return say('Jog annulé');
        case 'runTemplate': {
          if (needs()) return;
          const t = findTemplate(data, a.projectId, a.templateId);
          if (!t) return say('Modèle introuvable');
          const r = compile(t.template.graph, data.settings, { params: t.template.params, values: m.runValues[t.template.id] });
          if (r.errors.length) return say('Erreurs de compilation : lancement refusé');
          if (active || m.status?.state !== 'Idle') return say('Machine non prête (Idle requis)');
          m.send({ t: 'job.start', name: t.template.name, gcode: r.gcode });
          return say(`Lancement : ${t.template.name}`);
        }
      }
    };

    const launch = (en: Entry) => {
      const { m, data } = live.current;
      if (!(m.up && m.connected)) return 'Machine non connectée';
      const r = compile(en.template.graph, data.settings, { params: en.params, values: en.vals });
      if (r.errors.length) return 'Erreurs de compilation : lancement refusé';
      if (m.job.state === 'running' || m.job.state === 'paused' || m.status?.state !== 'Idle') return 'Machine non prête (Idle requis)';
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
          const err = launch(en);
          return setEntry(err ? { ...en, error: err } : null);
        }
        if (e.key === 'Backspace' || e.key === 'ArrowUp') return setEntry({ ...en, stage: 'input', idx: en.params.length - 1, buf: '', error: undefined });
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

    const onKey = (e: KeyboardEvent) => {
      if (editable(e.target) || isKeyCapturing()) return;
      const { data, pending, entry } = live.current;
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
        if (b && b.id === pending.binding.id) run(b.action);
        return;
      }
      const b = matchBinding(data.settings.keymap, e);
      if (!b) return;
      e.preventDefault();
      if (e.repeat) return;
      if (b.action.kind === 'runTemplate') {
        const t = findTemplate(data, b.action.projectId, b.action.templateId);
        if (t && t.template.params.length > 0) {
          const { m } = live.current;
          if (!(m.up && m.connected)) return say('Machine non connectée');
          const vals = paramValues(t.template.params, m.runValues[t.template.id]);
          return setEntry({ binding: b, template: t.template, where: whereOf(t.project), params: t.template.params, vals, idx: 0, buf: '', stage: 'input' });
        }
      }
      if (b.confirm) setPending({ binding: b, at: Date.now() });
      else run(b.action);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [m.enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  const body = useMemo(
    () => (pending ? { title: describeAction(pending.binding.action, data, m.step), details: detailsOf(pending.binding.action, data, m.step), combo: comboLabel(pending.binding) } : null),
    [pending, data, m.step],
  );

  const summary = useMemo(() => {
    if (!entry || entry.stage !== 'summary') return null;
    const r = compile(entry.template.graph, data.settings, { params: entry.params, values: entry.vals });
    return { lines: lineCount(r.gcode), errors: r.errors };
  }, [entry, data.settings]);

  if (!m.enabled) return null;
  return (
    <>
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
                  Entrée ou <kbd className="border border-c-line bg-c-raised px-2 py-0.5 font-mono font-bold">{comboLabel(entry.binding)}</kbd> pour lancer · Échap pour annuler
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
