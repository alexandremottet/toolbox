import { compile, compileSteps, NODE_SPECS, summarize, type JobInfo, type MachineSettings, type NcInclude, type Step, type Template, type TemplateParam } from '@toolbox/cnc-core';

export interface StepView extends Step {
  title: string;
  what: string;
  summary: string;
  color: string;
}

/** Block-by-block run of a template: each block is its own small job, Enter between blocks. */
export interface StepRun {
  template: Template;
  where: string;
  steps: StepView[];
  idx: number;
  phase: 'ready' | 'running' | 'error' | 'done';
  error?: string;
  /** Job name sent for the current step, and the job snapshot before it, to spot its own completion. */
  jobName?: string;
  before?: JobInfo;
}

/** Compiles the template and splits it per block; returns an error text on failure. */
export function buildStepRun(template: Template, where: string, settings: MachineSettings, params: TemplateParam[], vals: Record<string, number>, files?: Record<string, NcInclude>): StepRun | string {
  const r = compile(template.graph, settings, { params, values: vals, files });
  if (r.errors.length) return 'Erreurs de compilation : lancement refusé';
  const byId = new Map(template.graph.nodes.map((n) => [n.id, n]));
  const steps = compileSteps(r).map((s): StepView => {
    const node = s.nodeId ? byId.get(s.nodeId) : undefined;
    if (!node) return { ...s, title: 'Fin du programme', what: 'Remonte au Z de sécurité, arrête la broche (M5) et termine (M30).', summary: '', color: '#64748b' };
    const spec = NODE_SPECS[node.type];
    return { ...s, title: spec.label, what: spec.description, summary: summarize(node), color: spec.color };
  });
  return { template, where, steps, idx: 0, phase: 'ready' };
}

/** Full-screen view of the current block, the block list and what Enter will do. */
export function StepRunOverlay({ run, job, onClose }: { run: StepRun; job: JobInfo; onClose: () => void }) {
  const step = run.steps[run.idx];
  const n = run.steps.length;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" data-testid="step-overlay" onClick={run.phase === 'running' ? undefined : onClose}>
      <div role="dialog" aria-label="Pas à pas" className="panel flex w-full max-w-4xl flex-col gap-4 border-2 border-c-accent p-6 md:flex-row" onClick={(e) => e.stopPropagation()}>
        <ol className="flex max-h-[70vh] shrink-0 flex-col gap-0.5 overflow-y-auto md:w-56" aria-label="Blocs">
          {run.steps.map((s, k) => (
            <li
              key={k}
              aria-current={k === run.idx ? 'step' : undefined}
              className={`flex items-center gap-2 border-l-4 px-2 py-1 text-sm ${k === run.idx ? 'border-l-c-accent bg-c-hl-soft font-bold' : k < run.idx || run.phase === 'done' ? 'border-l-transparent text-c-muted line-through' : 'border-l-transparent'}`}
            >
              <span className="h-2.5 w-2.5 shrink-0" style={{ background: s.color }} aria-hidden />
              <span className="truncate">
                {k + 1}. {s.title}
              </span>
            </li>
          ))}
        </ol>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <p className="text-sm text-c-muted">
            Pas à pas · « {run.template.name} » — {run.where}
          </p>
          {run.phase === 'done' || !step ? (
            <p className="text-3xl font-bold">Programme terminé</p>
          ) : (
            <>
              <p className="text-3xl font-bold" data-testid="step-title">
                Bloc {run.idx + 1}/{n} · {step.title}
              </p>
              <p className="text-xl">{step.what}</p>
              {step.summary && <p className="font-mono text-lg text-c-muted">{step.summary}</p>}
              {step.lines.length ? (
                <pre className="max-h-48 overflow-auto border border-c-line bg-c-screen p-2 font-mono text-sm text-c-screen-fg" data-testid="step-gcode">
                  {step.lines.join('\n')}
                </pre>
              ) : (
                <p className="text-base text-c-muted">Aucun G-code : ce bloc prépare seulement les blocs suivants.</p>
              )}
            </>
          )}
          {run.error && (
            <p role="alert" className="text-lg text-c-alarm">
              {run.error}
            </p>
          )}
          <p className="mt-auto text-center text-xl" aria-live="polite" data-testid="step-hint">
            {run.phase === 'ready' && (step?.lines.length ? 'Entrée : exécuter ce bloc' : 'Entrée : bloc suivant')}
            {run.phase === 'running' && `Exécution… ${job.acked}/${job.total} lignes · Échap : arrêt`}
            {run.phase === 'error' && 'Échap : fermer'}
            {run.phase === 'done' && 'Entrée ou Échap : fermer'}
            {run.phase === 'ready' && ' · Échap : quitter (broche arrêtée)'}
          </p>
        </div>
      </div>
    </div>
  );
}
