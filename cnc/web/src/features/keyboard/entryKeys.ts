import { compile, matchBinding, programSections } from '@toolbox/cnc-core';
import { runBlocker } from '../../shared/machine';
import type { KeyCtx } from './ctx';
import { inRange, type Entry } from './model';
import { buildStepRun } from './StepRun';

/** Key handler of the param entry overlay. */
export function entryKeyHandler({ live, say, setEntry, setStep }: KeyCtx) {
  const launch = (en: Entry) => {
    const { m, data } = live.current;
    const r = compile(en.template.graph, data.settings, { params: en.params, values: en.vals, files: live.current.env.files });
    if (r.errors.length) return 'Erreurs de compilation : lancement refusé';
    const blocked = runBlocker(m);
    if (blocked) return blocked;
    m.setRunValues(en.template.id, en.vals);
    m.send({ t: 'job.start', name: en.template.name, gcode: r.gcode, sections: programSections(r, en.template.graph) });
    say(`Lancement : ${en.template.name}`);
    return null;
  };

  return (e: KeyboardEvent, en: Entry) => {
    const { data } = live.current;
    if (e.key === 'Escape') return setEntry(null);
    if (en.stage === 'summary') {
      if (e.repeat) return;
      if (e.key === 'Enter' || matchBinding(data.settings.keymap, e)?.id === en.binding.id) {
        if (en.mode === 'step') {
          const r = buildStepRun(en.template, en.where, data.settings, en.params, en.vals, live.current.env.files);
          if (typeof r === 'string') return setEntry({ ...en, error: r });
          live.current.m.setRunValues(en.template.id, en.vals);
          setEntry(null);
          return setStep(r);
        }
        const err = launch(en);
        return setEntry(err ? { ...en, error: err } : null);
      }
      if ((e.key === 'Backspace' || e.key === 'ArrowUp') && en.params.length > 0)
        return setEntry({ ...en, stage: 'input', idx: en.params.length - 1, buf: '', error: undefined });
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
}
