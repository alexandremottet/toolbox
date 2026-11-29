import type { MachineState } from '@toolbox/cnc-core';
import { useMachine } from '../../shared/machine';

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

const fmt = (n: number) => n.toFixed(3);

/** Top-bar link indicator: square + port. */
export function ConnIndicator() {
  const m = useMachine();
  const tone = !m.up ? 'bg-c-alarm' : m.connected ? 'bg-c-idle' : 'bg-c-muted';
  const text = !m.up ? 'Liaison perdue' : m.connected ? (m.port ?? 'Connecté') : 'Déconnecté';
  return (
    <span className="flex items-center gap-1.5 font-mono text-xs text-c-muted" title="Connexion machine">
      <span className={`inline-block h-2.5 w-2.5 ${tone}`} aria-hidden />
      {text}
    </span>
  );
}

/** Bottom status bar: state, work position, job progress. */
export function StatusBar() {
  const { status, job } = useMachine();
  const pct = job.total ? Math.round((job.acked / job.total) * 100) : 0;
  const running = job.state === 'running' || job.state === 'paused';
  return (
    <footer className="flex h-7 shrink-0 items-center gap-4 border-t border-c-line bg-c-panel px-3 font-mono text-xs tabular-nums" aria-label="État machine">
      <span className={`px-2 py-px font-sans font-bold uppercase tracking-wide ${TONE[status?.state ?? 'Unknown']}`} data-testid="state">
        {status?.state ?? 'Hors ligne'}
      </span>
      {(['x', 'y', 'z'] as const).map((a) => (
        <span key={a} className="text-c-muted">
          <span className="font-semibold uppercase text-c-accent">{a}</span> <span className="text-c-fg">{status ? fmt(status.wpos[a]) : '—'}</span>
        </span>
      ))}
      <span className="ml-auto flex items-center gap-2 text-c-muted">
        {job.name && <span className="max-w-48 truncate">{job.name}</span>}
        {(running || job.total > 0) && (
          <>
            <span className="h-1.5 w-28 bg-c-hover" aria-hidden>
              <span className="block h-full bg-c-accent" style={{ width: `${pct}%` }} />
            </span>
            <span className="text-c-fg">{pct} %</span>
          </>
        )}
      </span>
    </footer>
  );
}
