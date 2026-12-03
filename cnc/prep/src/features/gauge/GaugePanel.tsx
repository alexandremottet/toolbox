import { type GaugeResult, gauge3mf, gaugeDxf, pieceStl } from '@toolbox/cnc-stock';
import type { ExistingGauge, GaugeParams, JigSpec, PrepProject } from '../../shared/data';
import { CORNER_LABEL, effectiveGauge, existingFrom, jigOf } from '../../shared/prep';
import { Field, Section, downloadBytes, downloadText, safeName } from '../../shared/ui';

interface Props {
  project: PrepProject;
  /** Every project, to reuse the jig of one already printed. */
  projects: PrepProject[];
  result: GaugeResult | null;
  onChange: (fn: (p: PrepProject) => PrepProject) => void;
}

const CORNERS: [GaugeParams['corner'], string][] = [
  ['bl', 'Avant gauche'],
  ['br', 'Avant droit'],
  ['tl', 'Arrière gauche'],
  ['tr', 'Arrière droit'],
];

type Shape = Pick<JigSpec, 'style' | 'corner' | 'thickness' | 'holeDiameter' | 'counterboreDiameter' | 'counterboreDepth' | 'cornerRelief'>;

/** Starting values for a hand-entered jig: the one this project would print, else rough defaults. */
function manualStart(project: PrepProject): ExistingGauge {
  const own = jigOf({ ...project, stockMode: 'grid', gauge: { ...project.gauge, existing: null } });
  const g = project.gauge;
  const spec: JigSpec = own ?? { ...g, pitch: project.params.pitch, offsetX: 25, offsetY: 25, armX: 200, armY: 200 };
  const { style, corner, pitch, thickness, holeDiameter, counterboreDiameter, counterboreDepth, cornerRelief, offsetX, offsetY, armX, armY } = spec;
  return { style, corner, pitch, thickness, holeDiameter, counterboreDiameter, counterboreDepth, cornerRelief, offsetX, offsetY, armX, armY, source: 'manual', projectId: null, projectName: '' };
}

const fmt = (v: number): string => `${+v.toFixed(2)}`;

export function GaugePanel({ project, projects, result, onChange }: Props) {
  const g = project.gauge;
  const e = g.existing;
  const eg = effectiveGauge(g);
  const grid = project.stockMode === 'grid';
  const set = (patch: Partial<GaugeParams>) => onChange((p) => ({ ...p, gauge: { ...p.gauge, ...patch } }));
  const setExisting = (patch: Partial<ExistingGauge>) => onChange((p) => (p.gauge.existing ? { ...p, gauge: { ...p.gauge, existing: { ...p.gauge.existing, ...patch } } } : p));
  // A hand-entered jig is described by the same fields as a new one.
  const shape: Shape = e ?? g;
  const setShape = (patch: Partial<Shape>) => (e ? setExisting(patch) : set(patch));
  const fromProject = e?.source === 'project';
  const sources = projects.filter((p) => p.id !== project.id && p.stockMode === 'grid' && !!p.stockRect);
  const pick = (id: string) => {
    if (id === '') return onChange((p) => ({ ...p, gauge: { ...p.gauge, existing: p.gauge.existing && { ...p.gauge.existing, source: 'manual', projectId: null, projectName: '' } } }));
    const src = projects.find((p) => p.id === id);
    const ex = src && existingFrom(src);
    if (ex) set({ existing: ex });
  };
  const base = safeName(project.name);
  const num = (k: keyof Shape) => (n: number) => setShape({ [k]: n });
  const hasSupport = !!result?.pieces.some((pc) => pc.cutouts?.length);
  return (
    <div className="flex flex-col gap-3">
      <Section title="Patron de calage">
        <div className="seg" role="group" aria-label="Patron">
          <button aria-current={!e} onClick={() => set({ existing: null })}>
            Nouveau patron
          </button>
          <button aria-current={!!e} onClick={() => !e && set({ existing: manualStart(project) })}>
            Patron existant
          </button>
        </div>
        {e && (
          <>
            <label className="flex items-center justify-between gap-2 text-sm">
              Patron de
              <select className="tfield" aria-label="Patron de" value={fromProject ? (e.projectId ?? '') : ''} onChange={(ev) => pick(ev.target.value)}>
                <option value="">Saisie manuelle</option>
                {fromProject && !sources.some((p) => p.id === e.projectId) && <option value={e.projectId ?? ''}>{e.projectName}</option>}
                {sources.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            {fromProject && (
              <p className="text-xs text-c-muted" data-testid="existing-summary">
                Patron de « {e.projectName} » : {e.style === 'L' ? 'L' : 'deux butées'}, coin {CORNER_LABEL[e.corner]}, pas {fmt(e.pitch)} mm, coin du brut à X {fmt(e.offsetX)} / Y {fmt(e.offsetY)} mm du trou d’angle, bras {fmt(e.armX)} × {fmt(e.armY)} mm.
              </p>
            )}
            {!fromProject && grid && (
              <>
                <Field label="Coin du brut depuis le trou, X" value={e.offsetX} onChange={(n) => setExisting({ offsetX: n })} hint="Distance du trou d’angle du patron au coin du brut, vers le brut." />
                <Field label="Coin du brut depuis le trou, Y" value={e.offsetY} onChange={(n) => setExisting({ offsetY: n })} />
                <Field label="Longueur du bras X" value={e.armX} min={1} onChange={(n) => setExisting({ armX: n })} />
                <Field label="Longueur du bras Y" value={e.armY} min={1} onChange={(n) => setExisting({ armY: n })} />
                <Field label="Pas du patron" value={e.pitch} min={1} onChange={(n) => setExisting({ pitch: n })} />
              </>
            )}
            <p className="text-xs text-c-accent">Rien à imprimer : le brut se place pour ce patron{grid ? ' (refaire l’agencement ou le brut pour le caler)' : ''}. Les téléchargements servent à le réimprimer.</p>
          </>
        )}
        {!fromProject && grid && (
          <div className="seg" role="group" aria-label="Style du patron">
            <button aria-current={shape.style === 'L'} onClick={() => setShape({ style: 'L' })}>
              L
            </button>
            <button aria-current={shape.style === 'twoStops'} onClick={() => setShape({ style: 'twoStops' })}>
              Deux butées
            </button>
          </div>
        )}
        {!fromProject && (
          <>
            <label className="flex items-center justify-between gap-2 text-sm">
              Coin de référence
              <select className="tfield" aria-label="Coin de référence" value={shape.corner} onChange={(ev) => setShape({ corner: ev.target.value as GaugeParams['corner'] })}>
                {CORNERS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <Field label="Épaisseur du patron" value={shape.thickness} min={1} onChange={num('thickness')} />
            <Field label="Ø dégagement d’angle" value={shape.cornerRelief} min={0} onChange={num('cornerRelief')} />
            {grid && (
              <>
                <Field label="Ø trou" value={shape.holeDiameter} min={0.5} onChange={num('holeDiameter')} />
                <Field label="Ø lamage" value={shape.counterboreDiameter} min={0.5} onChange={num('counterboreDiameter')} />
                <Field label="Profondeur lamage" value={shape.counterboreDepth} min={0} onChange={num('counterboreDepth')} />
              </>
            )}
          </>
        )}
        {!result && <p className="text-c-muted">Il faut d’abord un brut (étape Brut).</p>}
      </Section>
      {grid && !e && (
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
          <button className="tbtn-accent self-start" onClick={() => downloadBytes(`${base}-patron.3mf`, gauge3mf(result.pieces, eg.thickness), 'model/3mf')}>
            Télécharger le 3MF
          </button>
          <button className="tbtn self-start" onClick={() => downloadText(`${base}-patron.dxf`, gaugeDxf(result.pieces), 'application/dxf')}>
            DXF du patron
          </button>
          <ul className="flex flex-col gap-1">
            {result.pieces.map((pc) => (
              <li key={pc.name} className="flex items-center justify-between gap-2 text-sm">
                <span>
                  {pc.name} ({(pc.bbox.maxX - pc.bbox.minX).toFixed(0)} × {(pc.bbox.maxY - pc.bbox.minY).toFixed(0)} × {(pc.thickness ?? eg.thickness).toFixed(0)} mm)
                </span>
                <button className="tbtn" aria-label={`STL ${pc.name}`} onClick={() => downloadBytes(`${base}-${safeName(pc.name)}.stl`, pieceStl(pc, eg.thickness), 'model/stl')}>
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
