import { useEffect, useMemo, useState } from 'react';
import {
  analyzeGcode,
  cleanGcode,
  compile,
  jobProgramLine,
  paramValues,
  programSections,
  remainingMs,
  segmentsDone,
  type CncData,
  type Template,
  type TemplateParam,
} from '@toolbox/cnc-core';
import { useData } from '../../shared/data';
import { formatRemaining, formatStopwatch, isHeld, runBlocker, useJobElapsed, useJobProgram, useMachine, useRunAction } from '../../shared/machine';
import { useLink } from '../../shared/link';
import { ConfirmButton } from '../../shared/ui/ConfirmButton';
import { IssueList, formatDuration, toolsLabel, toolsOf, useNc, useNcIncludes, useNcProgram, type NcFile } from '../../shared/nc';
import { NcViewer, SectionsViewer } from '../../shared/viewer';
import { ResumePanel } from './ResumePanel';
import { NumberInput } from '@toolbox/cnc-editor';
import { PrepJob } from './PrepJob';
import { type JobChoice } from './shared';

const NO_PARAMS: TemplateParam[] = [];

/** Prépa job of the choice: the pointing itself, or the one a .nc file is attached to. */
function jobOf(data: CncData, template: Template | undefined, nc: NcFile | undefined): Template | undefined {
  if (template?.kind === 'pointing') return template;
  if (!nc) return undefined;
  return data.pointings.find((p) => data.jobFiles[p.id]?.includes(nc.name));
}

export function Job({ jobs, initialKey }: { jobs: JobChoice[]; initialKey?: string }) {
  const m = useMachine();
  const link = useLink();
  const run = useRunAction();
  const { data } = useData();
  const [key, setKey] = useState(initialKey ?? jobs[0]?.key ?? '');
  const choice = jobs.find((j) => j.key === key) ?? jobs[0];
  const { setProjectId } = m;
  const choiceProject = choice?.projectId ?? null;
  useEffect(() => setProjectId(choiceProject), [choiceProject, setProjectId]);
  const template = choice?.template;
  const nc = choice?.nc;
  const loaded = useNcProgram(nc?.id);
  const { files } = useNc();
  const includes = useNcIncludes();
  const tools = nc ? toolsOf(nc, files) : [];
  const prog = loaded && loaded !== 'loading' ? loaded : null;
  const params = template?.params ?? NO_PARAMS;
  const stored = template ? m.runValues[template.id] : undefined;
  const shown = paramValues(params, stored);
  const typed = (k: string) => stored?.[k] ?? shown[k] ?? 0;
  const result = useMemo(
    () => (template ? compile(template.graph, data.settings, { params, values: stored, files: includes }) : null),
    [template, data.settings, params, stored, includes],
  );
  const gcode = template ? (result?.gcode ?? '') : (prog?.text ?? '');
  const lineCount = template ? (gcode !== '' ? gcode.replace(/\n$/, '').split('\n').length : 0) : (prog?.analysis.lineCount ?? 0);
  const { job, status } = m;
  const sections = useMemo(() => (template && result ? programSections(result, template.graph) : undefined), [template, result]);
  const streamed = useMemo(() => (sections ? cleanGcode(gcode) : []), [sections, gcode]);
  const active = job.state === 'running' || job.state === 'paused';
  const ready = template ? !!result && result.errors.length === 0 : !!prog && !prog.analysis.noCode;
  const canRun = ready && runBlocker(m) === null;
  const elapsed = useJobElapsed(job);
  const pct = job.total ? Math.round((job.acked / job.total) * 100) : 0;
  const runName = template?.name ?? nc?.name ?? '';
  const dangers = prog?.analysis.issues.filter((i) => i.level === 'danger') ?? [];
  const mine = !!prog && job.name === runName && job.state !== 'idle';
  const live = mine
    ? { done: segmentsDone(prog.analysis.path, jobProgramLine(job)), tool: status && m.connected ? status.wpos : null }
    : null;
  const hubProgram = useJobProgram(link, job, m.up);
  const left = remainingMs(job, {
    profile: hubProgram?.profile,
    path: mine ? prog.analysis.path : null,
    line: jobProgramLine(job),
    startLine: job.startLine,
    elapsedMs: elapsed,
  });
  const prepJob = jobOf(data, template, nc);
  const [resumeAt, setResumeAt] = useState<number | null>(null);
  const resuming = resumeAt !== null && ready && !active;
  useEffect(() => setResumeAt(null), [key, active]);
  const compiledAnalysis = useMemo(() => (resuming && template && gcode ? analyzeGcode(gcode) : null), [resuming, template, gcode]);
  const view = prog?.analysis ?? compiledAnalysis;
  return (
    <section className="panel flex flex-col gap-3 p-2 pt-0" aria-label="Travail">
      <h2 className="panel-header -mx-2">Programme</h2>
      {jobs.length === 0 ? (
        <p className="text-sm text-c-muted">Aucun modèle de projet disponible. Créez-en un dans un projet.</p>
      ) : (
        <select className="tfield" aria-label="Modèle à exécuter" value={choice?.key ?? ''} onChange={(e) => setKey(e.target.value)}>
          {[...new Set(jobs.map((j) => j.group))].map((g) => (
            <optgroup key={g} label={g}>
              {jobs
                .filter((j) => j.group === g)
                .map((j) => (
                  <option key={j.key} value={j.key}>
                    {j.label}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      )}
      {choice && params.length > 0 && (
        <div className="flex flex-col gap-1.5" aria-label="Paramètres du modèle">
          {params.map((p) => {
            const v = typed(p.key);
            const out = (p.min !== undefined && v < p.min) || (p.max !== undefined && v > p.max);
            return (
              <label key={p.key} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="min-w-24">{p.label}</span>
                <NumberInput
                  className="tfield w-24 text-right"
                  label={p.label}
                  value={v}
                  min={p.min}
                  max={p.max}
                  onChange={(n) => template && m.setRunValues(template.id, { ...shown, ...stored, [p.key]: n })}
                />
                {(p.min !== undefined || p.max !== undefined) && (
                  <span className={`text-xs ${out ? 'text-c-alarm' : 'text-c-muted'}`}>
                    {p.min ?? '…'} à {p.max ?? '…'}
                    {out ? ` · ramené à ${shown[p.key]}` : ''}
                  </span>
                )}
              </label>
            );
          })}
        </div>
      )}
      {prepJob && <PrepJob job={prepJob} jobs={jobs} onPick={setKey} />}
      {nc && (
        <p className="text-xs text-c-muted">
          {[toolsLabel(tools), nc.lineCount ? `≈ ${formatDuration(nc.seconds)}` : null].filter(Boolean).join(' · ')}.{' '}
          {prepJob
            ? 'Le fichier part du 0 0 du travail (bouton ci-dessus) et du Z palpé.'
            : 'Le fichier part de l’origine pièce posée : définir X Y (et Z) avant de lancer.'}
        </p>
      )}
      {nc && loaded === 'loading' && <p className="text-sm text-c-muted">Chargement du fichier…</p>}
      {nc && loaded === null && <p className="text-sm text-c-alarm">Fichier introuvable sur cet appareil : réimportez-le.</p>}
      {prog && <IssueList issues={prog.analysis.issues} />}
      {(result || prog) && <p className="font-mono text-xs text-c-muted">{lineCount} lignes de G-code</p>}
      {result &&
        result.errors.map((i, k) => (
          <p key={k} className="text-sm text-c-alarm">
            Erreur : {i.message}
          </p>
        ))}
      {result && result.errors.length > 0 && <p className="text-sm text-c-alarm">Exécution impossible tant que le modèle a des erreurs.</p>}
      {m.connected && status && status.state !== 'Idle' && !active && (
        <p className="text-xs text-c-muted">La machine doit être à l’arrêt (Idle).</p>
      )}
      <div className="flex flex-wrap gap-2">
        <ConfirmButton
          className="tbtn-accent"
          disabled={!canRun}
          question={
            dangers.length
              ? `Lancer malgré ${dangers.length === 1 ? 'l’alerte' : `les ${dangers.length} alertes`} ?`
              : 'Lancer le programme ?'
          }
          onConfirm={() => ready && m.send({ t: 'job.start', name: runName, gcode, sections })}
        >
          Lancer
        </ConfirmButton>
        <button className="tbtn" disabled={!ready || active || resuming} onClick={() => setResumeAt(0)}>
          Reprendre à partir d’ici…
        </button>
        <button className="tbtn" disabled={!m.up || job.state !== 'running' || isHeld(m)} onClick={() => run({ kind: 'holdResume' })}>
          Pause
        </button>
        <button className="tbtn" disabled={!m.up || !isHeld(m)} onClick={() => run({ kind: 'holdResume' })}>
          Reprendre
        </button>
        <button className="tbtn-danger" disabled={!m.up || !active} onClick={() => run({ kind: 'stop' })}>
          Stop
        </button>
      </div>
      {(active || job.state === 'done' || job.state === 'error' || job.state === 'stopped') && (
        <div className="flex flex-col gap-1">
          <div
            className="h-2 overflow-hidden bg-c-hover"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={job.total}
            aria-valuenow={job.acked}
          >
            <div className="h-full bg-c-accent" style={{ width: `${pct}%` }} />
          </div>
          <p className="font-mono text-xs text-c-muted">
            {job.name} · {job.acked}/{job.total} ({pct} %) · {job.state}
            {elapsed !== null ? ` · ${formatStopwatch(elapsed)}` : ''}
            {left ? ` · reste ${formatRemaining(left)}` : ''}
            {job.startLine !== undefined ? ` · reprise ligne ${job.startLine + 1}` : ''}
            {job.error ? ` · ${job.error}` : ''}
          </p>
        </div>
      )}
      {resuming && view && (
        <ResumePanel
          gcode={gcode}
          path={view.path}
          at={resumeAt}
          tools={nc ? tools : view.tools}
          disabled={!canRun}
          onClose={() => setResumeAt(null)}
          onStart={(plan) => {
            setResumeAt(null);
            m.send({ t: 'job.start', name: runName, gcode: plan.gcode, startLine: plan.startLine, preamble: plan.preamble.length });
          }}
        />
      )}
      {sections && !resuming && (
        <SectionsViewer
          lines={streamed}
          sections={sections}
          live={job.name === runName && job.state !== 'idle' && job.startLine === undefined ? { line: job.acked, tool: status && m.connected ? status.wpos : null } : null}
          diameterOf={(name) => {
            const f = files.find((x) => x.name === name);
            return f ? toolsOf(f, files)[0]?.diameter : undefined;
          }}
        />
      )}
      {view && view.path.count > 0 && (prog || resuming) && (
        <NcViewer
          path={view.path}
          toolDiameter={(nc ? tools : view.tools)[0]?.diameter ?? 3}
          live={resuming ? null : live}
          machine={status && m.connected ? status.wpos : null}
          marks={view.marks}
          resume={resuming ? { at: resumeAt, onAt: setResumeAt } : null}
        />
      )}
    </section>
  );
}
