import { matchBinding, stepGcode } from '@toolbox/cnc-core';
import { runBlocker } from '../../shared/machine';
import type { KeyCtx } from './ctx';
import type { StepRun } from './StepRun';

/** Key handler of the step-by-step run overlay. */
export function stepKeyHandler({ live, say, setStep, run, leaveStep }: KeyCtx) {
  return (e: KeyboardEvent, r: StepRun) => {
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
}
