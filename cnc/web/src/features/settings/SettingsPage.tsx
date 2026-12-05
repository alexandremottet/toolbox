import { useRef, type ReactNode } from 'react';
import { newId, normalizeData, resolveOptions, type Fixture, type MachineSettings } from '@toolbox/cnc-core';
import { downloadText } from '@toolbox/platform';
import { useData } from '../../shared/data';
import { useToast } from '../../shared/ui/Toast';
import { MachineOptionRows } from '../../shared/ui/MachineOptionRows';
import { NumberInput } from '@toolbox/cnc-editor';
import { useMachine } from '../../shared/machine';
import { GrblAxes } from './GrblAxes';
import { GrblHoming } from './GrblHoming';
import { HomeCornerPicker } from './HomeCornerPicker';

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span>{label}</span>
      <span className="flex items-center gap-1.5">{children}</span>
    </div>
  );
}

function Num({ label, value, onChange, step }: { label: string; value: number; onChange: (n: number) => void; step?: number }) {
  return (
    <Row label={label}>
      <NumberInput label={label} value={value} step={step} onChange={onChange} />
    </Row>
  );
}

export function SettingsPage() {
  const { data, update, replace } = useData();
  const toast = useToast();
  const { enabled } = useMachine();
  const file = useRef<HTMLInputElement>(null);
  const s = data.settings;
  const set = (fn: (s: MachineSettings) => MachineSettings) => update((d) => ({ ...d, settings: fn(d.settings) }));
  const grid = (patch: Partial<MachineSettings['grid']>) => set((x) => ({ ...x, grid: { ...x.grid, ...patch } }));
  const probe = (patch: Partial<MachineSettings['probe']>) => set((x) => ({ ...x, probe: { ...x.probe, ...patch } }));
  const jog = (patch: Partial<MachineSettings['jog']>) => set((x) => ({ ...x, jog: { ...x.jog, ...patch } }));
  const home = s.grid.reference === 'home';
  const homeText = s.machineHome
    ? `MPos X${s.machineHome.x} Y${s.machineHome.y}, ${s.machineHome.measured ? 'mesuré au dernier $H' : 'calculé depuis les réglages GRBL'}`
    : 'lu automatiquement à la connexion de la machine';
  const fixture = (id: string, patch: Partial<Fixture>) =>
    set((x) => ({ ...x, fixtures: x.fixtures.map((f) => (f.id === id ? { ...f, ...patch } : f)) }));

  const importFile = async (f: File) => {
    try {
      replace(normalizeData(JSON.parse(await f.text())));
      toast('Données importées');
    } catch {
      toast('Fichier JSON invalide');
    }
  };

  return (
    <div className="grid gap-3 md:grid-cols-2">
      <section className="panel flex flex-col gap-3 p-3 pt-0" aria-label="Grille">
        <h2 className="panel-header -mx-3">Grille du plateau</h2>
        <Num label="Pas X" value={s.grid.pitchX} step={0.1} onChange={(n) => grid({ pitchX: n })} />
        <Num label="Pas Y" value={s.grid.pitchY} step={0.1} onChange={(n) => grid({ pitchY: n })} />
        <Row label="Grille depuis le home machine">
          <input
            type="checkbox"
            aria-label="Grille depuis le home machine"
            checked={home}
            onChange={(e) => grid({ reference: e.target.checked ? 'home' : 'mpos' })}
          />
        </Row>
        <p className="-mt-2 text-xs text-c-muted">
          {s.grid.reference === 'home'
            ? `Trous mesurés depuis le home machine (${homeText}), quelle que soit l’origine pièce G54.`
            : 'Origine en coordonnées machine brutes.'}
        </p>
        <Row label="Coordonnées machine">
          <select
            className="tfield"
            aria-label="Coordonnées machine"
            value={s.machineCoords}
            onChange={(e) => set((x) => ({ ...x, machineCoords: e.target.value as MachineSettings['machineCoords'] }))}
          >
            <option value="grbl">GRBL (négatives)</option>
            <option value="home">Depuis le home (0 0 au home)</option>
          </select>
        </Row>
        <p className="-mt-2 text-xs text-c-muted">Affichage seulement : les commandes et la grille ne changent pas.</p>
        <HomeCornerPicker grid={s.grid} onChange={grid} />
        <Num
          label={home ? 'Distance home → 1er trou X' : 'Origine X (MPos)'}
          value={s.grid.originX}
          step={0.1}
          onChange={(n) => grid({ originX: n })}
        />
        <Num
          label={home ? 'Distance home → 1er trou Y' : 'Origine Y (MPos)'}
          value={s.grid.originY}
          step={0.1}
          onChange={(n) => grid({ originY: n })}
        />
        <Row label="Premier index">
          <select
            className="tfield"
            aria-label="Premier index"
            value={s.grid.indexBase}
            onChange={(e) => grid({ indexBase: Number(e.target.value) as 0 | 1 })}
          >
            <option value={0}>0</option>
            <option value={1}>1</option>
          </select>
        </Row>
        <Row label="Filetage">
          <input className="tfield w-24" aria-label="Filetage" value={s.grid.thread} onChange={(e) => grid({ thread: e.target.value })} />
        </Row>
      </section>

      <section className="panel flex flex-col gap-3 p-3 pt-0" aria-label="Équerres">
        <h2 className="panel-header -mx-3">Équerres (fixtures)</h2>
        <ul className="flex flex-col gap-2">
          {s.fixtures.map((f) => (
            <li key={f.id} className="row flex flex-wrap items-center gap-1.5 p-2" aria-label={`Équerre ${f.number}`}>
              <NumberInput
                className="tfield w-16"
                label={`Numéro ${f.name}`}
                value={f.number}
                onChange={(n) => fixture(f.id, { number: n })}
              />
              <input
                className="tfield min-w-0 flex-1"
                aria-label={`Nom ${f.number}`}
                value={f.name}
                onChange={(e) => fixture(f.id, { name: e.target.value })}
              />
              <NumberInput
                className="tfield w-20 text-right"
                label={`dx ${f.name}`}
                value={f.dx}
                step={0.1}
                onChange={(n) => fixture(f.id, { dx: n })}
              />
              <NumberInput
                className="tfield w-20 text-right"
                label={`dy ${f.name}`}
                value={f.dy}
                step={0.1}
                onChange={(n) => fixture(f.id, { dy: n })}
              />
              <label className="flex items-center gap-1 text-sm">
                <input
                  type="checkbox"
                  aria-label={`0 propre ${f.name}`}
                  checked={!!f.zero}
                  onChange={(e) => fixture(f.id, { zero: e.target.checked ? { x: 0, y: 0 } : undefined })}
                />
                0 propre
              </label>
              {f.zero && (
                <>
                  <NumberInput
                    className="tfield w-20 text-right"
                    label={`0 X ${f.name}`}
                    value={f.zero.x}
                    step={0.1}
                    onChange={(n) => fixture(f.id, { zero: { x: n, y: f.zero!.y } })}
                  />
                  <NumberInput
                    className="tfield w-20 text-right"
                    label={`0 Y ${f.name}`}
                    value={f.zero.y}
                    step={0.1}
                    onChange={(n) => fixture(f.id, { zero: { x: f.zero!.x, y: n } })}
                  />
                </>
              )}
              <button
                className="tbtn-danger"
                aria-label={`Supprimer ${f.name}`}
                onClick={() => set((x) => ({ ...x, fixtures: x.fixtures.filter((y) => y.id !== f.id) }))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
        <button
          className="tbtn self-start"
          onClick={() =>
            set((x) => ({
              ...x,
              fixtures: [
                ...x.fixtures,
                { id: newId(), number: Math.max(0, ...x.fixtures.map((f) => f.number)) + 1, name: 'Nouvelle équerre', dx: 0, dy: 0 },
              ],
            }))
          }
        >
          Ajouter une équerre
        </button>
      </section>

      <section className="panel flex flex-col gap-3 p-3 pt-0" aria-label="Palpage">
        <h2 className="panel-header -mx-3">Palpage Z</h2>
        <Num label="Épaisseur plaque" value={s.probe.plateThickness} step={0.1} onChange={(n) => probe({ plateThickness: n })} />
        <Num label="Course max" value={s.probe.maxTravel} onChange={(n) => probe({ maxTravel: n })} />
        <Num label="Avance rapide" value={s.probe.feedFast} onChange={(n) => probe({ feedFast: n })} />
        <Num label="Avance lente" value={s.probe.feedSlow} onChange={(n) => probe({ feedSlow: n })} />
        <Num label="Dégagement" value={s.probe.retract} step={0.5} onChange={(n) => probe({ retract: n })} />
      </section>

      <section className="panel flex flex-col gap-3 p-3 pt-0" aria-label="Jog et liaison">
        <h2 className="panel-header -mx-3">Jog et liaison</h2>
        <Row label="Pas de jog (mm)">
          <input
            className="tfield w-40"
            aria-label="Pas de jog"
            defaultValue={s.jog.steps.join(', ')}
            onBlur={(e) => {
              const steps = e.target.value
                .split(/[,;\s]+/)
                .map(Number)
                .filter((n) => Number.isFinite(n) && n > 0);
              if (steps.length) jog({ steps });
            }}
          />
        </Row>
        <Num label="Avance jog XY" value={s.jog.feedXY} onChange={(n) => jog({ feedXY: n })} />
        <Num label="Avance jog Z" value={s.jog.feedZ} onChange={(n) => jog({ feedZ: n })} />
        <Num label="Z de sécurité" value={s.safeZ} step={0.5} onChange={(n) => set((x) => ({ ...x, safeZ: n }))} />
        <Num label="Baud" value={s.baud} onChange={(n) => set((x) => ({ ...x, baud: n }))} />
      </section>

      <section className="panel flex flex-col gap-3 p-3 pt-0" aria-label="Comportement machine">
        <h2 className="panel-header -mx-3">Comportement machine</h2>
        <p className="text-xs text-c-muted">Valeurs par défaut ; chaque projet, puis l’écran Machine, peut les changer.</p>
        <MachineOptionRows
          level="global"
          resolved={resolveOptions(s)}
          onChange={(k, v) => v !== undefined && set((x) => ({ ...x, options: { ...x.options, [k]: v } }))}
        />
      </section>

      {enabled && <GrblAxes />}
      {enabled && <GrblHoming />}

      <section className="panel flex flex-col gap-3 p-3 pt-0 md:col-span-2" aria-label="Données">
        <h2 className="panel-header -mx-3">Données</h2>
        <div className="flex flex-wrap gap-2">
          <button className="tbtn" onClick={() => downloadText('cnc-data.json', JSON.stringify(data, null, 2), 'application/json')}>
            Exporter (JSON)
          </button>
          <button className="tbtn" onClick={() => file.current?.click()}>
            Importer (JSON)
          </button>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            hidden
            aria-label="Fichier à importer"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importFile(f);
              e.target.value = '';
            }}
          />
        </div>
        <p className="text-xs text-c-muted">
          L’export contient tout : projets, bibliothèque, réglages machine, raccourcis clavier et personnalisation (couleurs, palette,
          étiquettes, textes et icônes des touches). L’import remplace tout.
        </p>
      </section>
    </div>
  );
}
