import { jobCornerOffset, formatNumber, type Template } from '@toolbox/cnc-core';
import { useData } from '../../shared/data';
import { useMachine, useRunAction } from '../../shared/machine';
import { ConfirmButton } from '../../shared/ui/ConfirmButton';
import { useNc } from '../../shared/nc';
import { type JobChoice } from './shared';

/** Prépa job: where the patron goes, the one-click work zero, and its .nc files. */
export function PrepJob({ job, jobs, onPick }: { job: Template; jobs: JobChoice[]; onPick: (key: string) => void }) {
  const m = useMachine();
  const run = useRunAction();
  const { data, update } = useData();
  const { files } = useNc();
  const meta = data.pointingMeta[job.id];
  const names = data.jobFiles[job.id] ?? [];
  const others = files.filter((f) => !f.noCode && !names.includes(f.name));
  const setNames = (next: string[]) =>
    update((d) => {
      const jobFiles = { ...d.jobFiles };
      if (next.length) jobFiles[job.id] = next;
      else delete jobFiles[job.id];
      return { ...d, jobFiles };
    });
  const busy = m.job.state === 'running' || m.job.state === 'paused';
  const z = meta ? jobCornerOffset(meta) : null;
  return (
    <div className="flex flex-col gap-2 border border-c-line p-2" aria-label="Travail Prépa">
      <p className="text-sm font-semibold">Travail : {job.name}</p>
      {meta ? (
        <>
          <p className="text-xs text-c-muted">
            Patron vissé au trou {meta.refHole.i}·{meta.refHole.j}
            {z && (z.x !== 0 || z.y !== 0)
              ? `, 0 0 du travail à X${formatNumber(z.x)} Y${formatNumber(z.y)} de ce trou`
              : ', 0 0 du travail sur ce trou'}
            . Faire d’abord le zéro X Y sur ce trou ; Z : palpage sur le dessus.
          </p>
          <ConfirmButton
            className="tbtn-accent self-start"
            disabled={!m.up || !m.connected || busy}
            question={`Origine X Y posée sur le trou ${meta.refHole.i}·${meta.refHole.j} du patron : aller au coin du brut (X${formatNumber(z?.x ?? 0)} Y${formatNumber(z?.y ?? 0)}) et en faire le 0 0 du travail ?`}
            onConfirm={() => void run({ kind: 'workZero', templateId: job.id })}
          >
            Aller au 0 0 du travail
          </ConfirmButton>
        </>
      ) : (
        <p className="text-xs text-c-warn">Pas d’origine connue pour ce travail : réimporter depuis Prépa CNC.</p>
      )}
      <div className="flex flex-col gap-1" aria-label="Fichiers .nc du travail">
        <span className="text-xs text-c-muted">Fichiers .nc du travail</span>
        {names.length === 0 && <span className="text-xs text-c-muted">Aucun.</span>}
        {names.map((n) => {
          const f = files.find((x) => x.name === n);
          const choice = f && jobs.find((j) => j.nc?.id === f.id);
          return (
            <div key={n} className="flex items-center gap-1 text-sm">
              {choice ? (
                <button className="tbtn" onClick={() => onPick(choice.key)}>
                  {n}
                </button>
              ) : (
                <span className="text-c-warn">{n} (absent de cet appareil)</span>
              )}
              <button className="tbtn px-2" aria-label={`Retirer ${n}`} onClick={() => setNames(names.filter((x) => x !== n))}>
                ×
              </button>
            </div>
          );
        })}
        {others.length > 0 && (
          <select
            className="tfield"
            aria-label="Joindre un fichier .nc"
            value=""
            onChange={(e) => e.target.value && setNames([...names, e.target.value])}
          >
            <option value="">Joindre un fichier .nc…</option>
            {others.map((f) => (
              <option key={f.id} value={f.name}>
                {f.name}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}
