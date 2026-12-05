import { useState } from 'react';
import { machineCoordDisplay, type Axis } from '@toolbox/cnc-core';
import { useData } from '../../shared/data';
import { useMachine, useRunAction } from '../../shared/machine';
import { fmt } from './shared';

/** WPos of one axis; clicked, it becomes a field whose value is set as the current work coordinate (G10 L20). */
function WposValue({ axis, value, canSet, onSet }: { axis: Axis; value: number; canSet: boolean; onSet: (n: number) => void }) {
  const [edit, setEdit] = useState<string | null>(null);
  if (edit === null) {
    return (
      <button
        className="text-right text-4xl leading-tight hover:underline disabled:hover:no-underline"
        disabled={!canSet}
        title={canSet ? `Définir la coordonnée pièce ${axis.toUpperCase()} ici` : undefined}
        aria-label={`Définir ${axis.toUpperCase()}`}
        onClick={() => setEdit(fmt(value))}
      >
        {fmt(value)}
      </button>
    );
  }
  const submit = () => {
    const n = Number(edit.trim().replace(',', '.'));
    if (edit.trim() !== '' && Number.isFinite(n)) onSet(n);
    setEdit(null);
  };
  return (
    <input
      autoFocus
      inputMode="decimal"
      aria-label={`Coordonnée pièce ${axis.toUpperCase()}`}
      className="tfield w-full text-right text-3xl"
      value={edit}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setEdit(e.target.value)}
      onBlur={() => setEdit(null)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') submit();
        else if (e.key === 'Escape') setEdit(null);
      }}
    />
  );
}

export function Dro() {
  const m = useMachine();
  const run = useRunAction();
  const { status, home: measured } = m;
  const { data } = useData();
  const home = measured ?? data.settings.machineHome;
  const canSet = m.up && m.connected && m.job.state !== 'running' && m.job.state !== 'paused';
  const homeCoords = data.settings.machineCoords === 'home';
  const [fromHomeToggle, setFromHome] = useState(false);
  const fromHome = fromHomeToggle && !homeCoords;
  const axes = ['x', 'y', 'z'] as const;
  const big = (a: Axis) => {
    if (!status) return '—';
    if (!fromHome) return fmt(status.wpos[a]);
    const v = machineCoordDisplay(status.mpos[a], home?.[a], 'home');
    return v === undefined ? '—' : fmt(v);
  };
  const machine = (a: Axis) => {
    if (!status) return '—';
    const v = machineCoordDisplay(status.mpos[a], home?.[a], data.settings.machineCoords);
    return v === undefined ? '—' : fmt(v);
  };
  return (
    <section className="panel flex flex-col" aria-label="Positions">
      <div className="panel-header">
        <span>Position</span>
        {status?.pins && <span className="ml-auto font-mono normal-case tracking-normal">Pn:{status.pins}</span>}
        {!homeCoords && (
          <button className={`tbtn ${status?.pins ? '' : 'ml-auto'}`} aria-pressed={fromHome} onClick={() => setFromHome((v) => !v)}>
            {fromHome ? 'Voir pièce' : 'Voir depuis home'}
          </button>
        )}
      </div>
      <div className="m-2 grid grid-cols-[auto_1fr_auto] items-baseline gap-x-4 gap-y-1 border border-c-line bg-c-screen px-3 py-2 font-mono tabular-nums text-c-screen-fg">
        <span />
        <span className="text-right text-xs uppercase tracking-wide text-c-screen-muted">{fromHome ? 'Depuis home' : 'WPos pièce'}</span>
        <span className="min-w-24 text-right text-xs uppercase tracking-wide text-c-screen-muted">
          {homeCoords ? 'Machine (depuis home)' : 'MPos machine'}
        </span>
        {axes.map((a) => (
          <div key={a} className="contents">
            <span className="text-2xl font-bold uppercase text-c-accent">{a}</span>
            {status && !fromHome ? (
              <WposValue axis={a} value={status.wpos[a]} canSet={canSet} onSet={(n) => run({ kind: 'setWork', values: { [a]: n } })} />
            ) : (
              <span className="text-right text-4xl leading-tight">{big(a)}</span>
            )}
            <span className="text-right text-sm text-c-screen-muted">{machine(a)}</span>
          </div>
        ))}
      </div>
      {!fromHome && canSet && (
        <p className="px-2 text-xs text-c-muted">
          Cliquez une coordonnée pièce pour la saisir : la position actuelle prend cette valeur (Entrée valide, Échap annule).
        </p>
      )}
      {(fromHome || homeCoords) && (!home || home.z === undefined) && (
        <p className="px-2 text-xs text-c-muted">Faites un home ($H) pour mesurer depuis l’origine machine.</p>
      )}
      {(fromHome || homeCoords) && home && !measured && (
        <p className="px-2 text-xs text-c-muted">Home calculé depuis les réglages GRBL ; un $H le mesure.</p>
      )}
      {status && (
        <p className="px-2 pb-2 font-mono text-xs text-c-muted">
          F{status.feed} · S{status.spindle}
        </p>
      )}
    </section>
  );
}
