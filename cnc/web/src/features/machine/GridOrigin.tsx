import { useState } from 'react';
import { gridHomeMissing, teachGridOrigin, workOriginFromGrid } from '@toolbox/cnc-core';
import { useData } from '../../shared/data';
import { runBlocker, useMachine, useRunAction } from '../../shared/machine';
import { ConfirmButton } from '../../shared/ui/ConfirmButton';
import { NumberInput } from '@toolbox/cnc-editor';
import { fmt } from './shared';

export function GridOrigin() {
  const m = useMachine();
  const run = useRunAction();
  const { data, update } = useData();
  const { settings } = data;
  const base = settings.grid.indexBase;
  const [i, setI] = useState<number>(base);
  const [j, setJ] = useState<number>(base);
  const [fixtureId, setFixtureId] = useState('');
  const can = m.up && m.connected;
  const pos = workOriginFromGrid(settings, { i, j, fixtureId: fixtureId || null });
  const missing = gridHomeMissing(settings);
  const hole = (mode: 'set' | 'goto') => run({ kind: 'gridHole', i, j, fixtureId: fixtureId || null, mode });
  const blocked = runBlocker(m) !== null;
  return (
    <section className="panel flex flex-col gap-3 p-2 pt-0" aria-label="Origine depuis la grille">
      <h2 className="panel-header -mx-2">Origine depuis la grille</h2>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-1.5">
          Trou X
          <NumberInput className="tfield w-16" label="Indice trou X" value={i} step={1} onChange={setI} />
        </label>
        <label className="flex items-center gap-1.5">
          Trou Y
          <NumberInput className="tfield w-16" label="Indice trou Y" value={j} step={1} onChange={setJ} />
        </label>
        <select className="tfield" aria-label="Équerre" value={fixtureId} onChange={(e) => setFixtureId(e.target.value)}>
          <option value="">Sans équerre</option>
          {settings.fixtures.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </div>
      <p className="font-mono text-sm" data-testid="grid-pos">
        MPos X{fmt(pos.x)} Y{fmt(pos.y)}
      </p>
      <p className="text-xs text-c-muted">
        {settings.grid.reference === 'mpos'
          ? 'Depuis les MPos brutes (Réglages → grille).'
          : settings.machineHome && !missing
            ? `Depuis le home machine (MPos X${fmt(settings.machineHome.x)} Y${fmt(settings.machineHome.y)}, ${settings.machineHome.measured ? 'mesuré au dernier $H' : 'calculé depuis GRBL'}), quelle que soit l’origine pièce.`
            : m.connected
              ? 'Lecture du home machine…'
              : 'Le home machine est lu à la connexion.'}
      </p>
      <ConfirmButton
        className="tbtn self-start"
        disabled={!can || missing || !m.status}
        question={`La broche est au-dessus du trou ${base}·${base} ?`}
        onConfirm={() =>
          m.status &&
          update((d) => ({
            ...d,
            settings: { ...d.settings, grid: { ...d.settings.grid, ...teachGridOrigin(d.settings, m.status!.mpos) } },
          }))
        }
      >
        Le trou {base}·{base} est ici
      </ConfirmButton>
      <div className="flex flex-wrap gap-2">
        <button className="tbtn-accent" disabled={blocked || missing} onClick={() => hole('set')}>
          Définir l’origine XY
        </button>
        <button className="tbtn" disabled={blocked || missing} onClick={() => hole('goto')}>
          Aller à
        </button>
      </div>
    </section>
  );
}
