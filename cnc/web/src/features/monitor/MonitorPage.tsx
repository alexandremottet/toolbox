import { segmentsDone, type JobState, type MachineState } from '@toolbox/cnc-core';
import { useLink } from '../../shared/link';
import { formatStopwatch, useJobElapsed } from '../../shared/machine';
import { ConfirmButton } from '../../shared/ui/ConfirmButton';
import { NcViewer } from '../../shared/viewer';
import { useHub } from './useHub';
import { useJobProgram } from './useJobProgram';

const JOB_LABEL: Record<JobState, string> = {
  idle: 'Aucun programme',
  running: 'En cours',
  paused: 'En pause',
  done: 'Terminé',
  error: 'Erreur',
  stopped: 'Arrêté',
};

const TONE: Record<MachineState, string> = {
  Idle: 'bg-c-idle text-black',
  Run: 'bg-c-run text-black',
  Jog: 'bg-c-run text-black',
  Home: 'bg-c-run text-black',
  Hold: 'bg-c-warn text-black',
  Door: 'bg-c-warn text-black',
  Check: 'bg-c-warn text-black',
  Sleep: 'bg-c-warn text-black',
  Alarm: 'bg-c-alarm text-white',
  Unknown: 'bg-c-hover text-c-muted',
};

/** Read-only view of a machine driven from another computer: the running program, its times, and the stop. */
export function MonitorPage() {
  const link = useLink();
  const hub = useHub(link);
  const { job, status } = hub;
  const loaded = useJobProgram(link, job, hub.up);
  const elapsed = useJobElapsed(job, hub.skew);
  const pct = job.total ? Math.round((job.acked / job.total) * 100) : 0;
  const online = hub.up && hub.connected;
  const linkText = !hub.up ? 'Liaison perdue' : hub.connected ? 'Machine connectée' : 'Machine déconnectée';
  return (
    <div className="flex h-screen flex-col bg-c-bg text-c-fg" data-testid="monitor-root">
      <header className="flex h-11 shrink-0 items-center gap-3 border-b border-c-line bg-c-panel px-3">
        <h1 className="text-sm font-bold tracking-widest">CNC · MONITEUR</h1>
        <span className="flex items-center gap-1.5 font-mono text-xs text-c-muted">
          <span className={`inline-block h-2.5 w-2.5 ${!hub.up ? 'bg-c-alarm' : hub.connected ? 'bg-c-idle' : 'bg-c-muted'}`} aria-hidden />
          {linkText}
        </span>
        <span className={`ml-auto px-2 py-px text-xs font-bold uppercase tracking-wide ${TONE[status?.state ?? 'Unknown']}`} data-testid="state">
          {status?.state ?? 'Hors ligne'}
        </span>
      </header>
      <main className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 p-3">
          <section className="panel flex flex-col gap-3 p-3 pt-0" aria-label="Programme">
            <h2 className="panel-header -mx-3">Programme</h2>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="text-lg font-semibold">{job.name || '—'}</span>
              <span className="text-sm text-c-muted" data-testid="job-state">
                {JOB_LABEL[job.state]}
              </span>
            </div>
            <div className="h-3 overflow-hidden bg-c-hover" role="progressbar" aria-valuemin={0} aria-valuemax={job.total} aria-valuenow={job.acked}>
              <div className="h-full bg-c-accent" style={{ width: `${pct}%` }} />
            </div>
            <dl className="grid grid-cols-2 gap-3 font-mono tabular-nums sm:grid-cols-4">
              <Figure label="Avancement" value={job.total ? `${pct} %` : '—'} />
              <Figure label="Lignes" value={job.total ? `${job.acked}/${job.total}` : '—'} />
              <Figure label="Écoulé" value={elapsed !== null ? formatStopwatch(elapsed) : '—'} />
            </dl>
            {job.error && <p className="text-sm text-c-alarm">{job.error}</p>}
          </section>

          <section className="panel flex flex-wrap items-center gap-x-6 gap-y-2 p-3" aria-label="Position">
            {(['x', 'y', 'z'] as const).map((a) => (
              <span key={a} className="font-mono text-lg tabular-nums">
                <span className="font-semibold uppercase text-c-accent">{a}</span> {status ? status.wpos[a].toFixed(3) : '—'}
              </span>
            ))}
            <span className="ml-auto flex flex-col items-end gap-1">
              <ConfirmButton className="tbtn-danger px-4 py-2 text-base font-bold" danger disabled={!online} question="Arrêter la machine ?" onConfirm={() => link.send({ t: 'job.stop' })}>
                Arrêt d’urgence
              </ConfirmButton>
              <span className="text-xs text-c-muted">Arrête le programme et la broche. Ne remplace pas l’arrêt d’urgence de la machine.</span>
            </span>
          </section>

          {loaded && loaded.analysis.path.count > 0 && (
            <section className="panel p-2" aria-label="Vue 3D">
              <NcViewer
                path={loaded.analysis.path}
                toolDiameter={loaded.analysis.tools[0]?.diameter ?? 3}
                live={{ done: segmentsDone(loaded.analysis.path, job.acked), tool: status && hub.connected ? status.wpos : null }}
                marks={loaded.analysis.marks}
              />
            </section>
          )}
        </div>
      </main>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <dt className="font-sans text-xs text-c-muted">{label}</dt>
      <dd className="text-xl">{value}</dd>
    </div>
  );
}
