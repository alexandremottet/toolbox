import { type GaugeResult, gauge3mf, gaugeDxf, pieceStl } from '@toolbox/cnc-stock';
import type { GaugeParams, PrepProject } from '../../shared/data';
import { Field, Section, downloadBytes, downloadText, safeName } from '../../shared/ui';

interface Props {
  project: PrepProject;
  result: GaugeResult | null;
  onChange: (fn: (p: PrepProject) => PrepProject) => void;
}

const CORNERS: [GaugeParams['corner'], string][] = [
  ['bl', 'Avant gauche'],
  ['br', 'Avant droit'],
  ['tl', 'Arrière gauche'],
  ['tr', 'Arrière droit'],
];

export function GaugePanel({ project, result, onChange }: Props) {
  const g = project.gauge;
  const grid = project.stockMode === 'grid';
  const set = (patch: Partial<GaugeParams>) => onChange((p) => ({ ...p, gauge: { ...p.gauge, ...patch } }));
  const base = safeName(project.name);
  const num = (k: keyof GaugeParams) => (n: number) => set({ [k]: n });
  const hasSupport = !!result?.pieces.some((pc) => pc.cutouts?.length);
  return (
    <div className="flex flex-col gap-3">
      <Section title="Patron de calage">
        {grid && (
          <div className="seg" role="group" aria-label="Style du patron">
            <button aria-current={g.style === 'L'} onClick={() => set({ style: 'L' })}>
              L
            </button>
            <button aria-current={g.style === 'twoStops'} onClick={() => set({ style: 'twoStops' })}>
              Deux butées
            </button>
          </div>
        )}
        <label className="flex items-center justify-between gap-2 text-sm">
          Coin de référence
          <select className="tfield" aria-label="Coin de référence" value={g.corner} onChange={(e) => set({ corner: e.target.value as GaugeParams['corner'] })}>
            {CORNERS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <Field label="Épaisseur du patron" value={g.thickness} min={1} onChange={num('thickness')} />
        <Field label="Ø dégagement d’angle" value={g.cornerRelief} min={0} onChange={num('cornerRelief')} />
        {grid && (
          <>
            <Field label="Ø trou" value={g.holeDiameter} min={0.5} onChange={num('holeDiameter')} />
            <Field label="Ø lamage" value={g.counterboreDiameter} min={0.5} onChange={num('counterboreDiameter')} />
            <Field label="Profondeur lamage" value={g.counterboreDepth} min={0} onChange={num('counterboreDepth')} />
          </>
        )}
        {!result && <p className="text-c-muted">Il faut d’abord un brut (étape Brut).</p>}
      </Section>
      {grid && (
        <Section title="Support">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={g.support} onChange={(e) => set({ support: e.target.checked })} />
            Plaque support sous le brut
          </label>
          <p className="text-xs text-c-muted">Pour les pièces fines aux trous traversants : dégagements sous chaque trou, vissée sur la grille. Le patron est rehaussé à support + épaisseur du brut ({project.params.thickness} mm).</p>
          {g.support && (
            <>
              <Field label="Épaisseur du support" value={g.supportThickness} min={1} onChange={(n) => set({ supportThickness: n })} />
              <Field label="Marge des dégagements" value={g.reliefMargin} min={0} onChange={(n) => set({ reliefMargin: n })} />
              <Field label="Retrait du support" value={g.supportInset} min={0} onChange={(n) => set({ supportInset: n })} />
              {result && !hasSupport && <p className="text-xs text-c-muted">Aucun trou traversant : pas de support.</p>}
            </>
          )}
        </Section>
      )}
      {result && (
        <Section title="Téléchargements">
          {result.warnings.map((w) => (
            <p key={w} className="text-xs text-c-warn" role="alert">
              {w}
            </p>
          ))}
          {result.holeColumnX !== null && (
            <p className="text-xs text-c-muted">
              Vis du patron : colonne X = {result.holeColumnX} mm, rangée Y = {result.holeRowY} mm (plan). Leur croisement est l’origine des programmes.
            </p>
          )}
          <button className="tbtn-accent self-start" onClick={() => downloadBytes(`${base}-patron.3mf`, gauge3mf(result.pieces, g.thickness), 'model/3mf')}>
            Télécharger le 3MF
          </button>
          <button className="tbtn self-start" onClick={() => downloadText(`${base}-patron.dxf`, gaugeDxf(result.pieces), 'application/dxf')}>
            DXF du patron
          </button>
          <ul className="flex flex-col gap-1">
            {result.pieces.map((pc) => (
              <li key={pc.name} className="flex items-center justify-between gap-2 text-sm">
                <span>
                  {pc.name} ({(pc.bbox.maxX - pc.bbox.minX).toFixed(0)} × {(pc.bbox.maxY - pc.bbox.minY).toFixed(0)} × {(pc.thickness ?? g.thickness).toFixed(0)} mm)
                </span>
                <button className="tbtn" aria-label={`STL ${pc.name}`} onClick={() => downloadBytes(`${base}-${safeName(pc.name)}.stl`, pieceStl(pc, g.thickness), 'model/stl')}>
                  STL
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
