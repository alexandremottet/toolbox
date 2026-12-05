import { OptNumberInput } from '@toolbox/cnc-editor';
import type { Rect } from '@toolbox/cnc-stock';
import type { PrepProject, StockParams } from '../../shared/data';
import { Field, Section } from '../../shared/ui';

interface Props {
  project: PrepProject;
  busy: boolean;
  /** Parts bbox, to seed a forced stock. */
  bbox: Rect | null;
  onChange: (fn: (p: PrepProject) => PrepProject) => void;
  onMinimum: () => void;
  onSnap: () => void;
  /** Absent = no stock to turn. */
  onRotate?: (() => void) | undefined;
}

export function StockPanel({ project, busy, bbox, onChange, onMinimum, onSnap, onRotate }: Props) {
  const prm = project.params;
  const set = (k: keyof StockParams) => (n: number) => onChange((p) => ({ ...p, params: { ...p.params, [k]: n } }));
  const setRect = (patch: Partial<Rect>) =>
    onChange((p) => {
      const base = p.stockRect ?? bbox ?? { x: 0, y: 0, w: 100, h: 100 };
      const r = { ...base, ...patch };
      return { ...p, stockRect: r.w > 0 && r.h > 0 ? r : base };
    });
  const grid = project.stockMode === 'grid';
  const r = project.stockRect;
  const turn = (
    <>
      <button className="tbtn self-start" disabled={!onRotate} onClick={onRotate}>
        Tourner le brut de 90°
      </button>
      <p className="text-xs text-c-muted">Le brut, les pièces et les vis tournent ensemble (sens anti-horaire) ; le coin avant gauche reste en place{grid ? ', au trou de grille près' : ''}.</p>
    </>
  );

  return (
    <div className="flex flex-col gap-3">
      <Section title="Mode">
        <div className="seg" role="group" aria-label="Mode de brut">
          <button aria-current={grid} onClick={() => onChange((p) => ({ ...p, stockMode: 'grid' }))}>
            Grille
          </button>
          <button aria-current={!grid} onClick={() => onChange((p) => ({ ...p, stockMode: 'free' }))}>
            Sans grille
          </button>
        </div>
        <Field label="Épaisseur du brut" value={prm.thickness} min={0.1} onChange={set('thickness')} />
        <Field label="Ø outil (bordure)" value={prm.toolDiameter} min={0} max={50} onChange={set('toolDiameter')} />
        <p className="text-xs text-c-muted">La fraise prend une bande de ce Ø autour de chaque pièce : marges et vis comptent depuis cette bordure. Les bordures de deux pièces peuvent se superposer (écart entre pièces ≥ max(écart, Ø outil)). 0 = aucune.</p>
      </Section>
      {grid ? (
        <>
          <Section title="Vis sur la grille">
            <Field label="Pas de la grille" value={prm.pitch} min={1} onChange={set('pitch')} />
            <Field label="Ø tête de vis" value={prm.headDiameter} min={0} onChange={set('headDiameter')} />
            <Field label="Marge vis (tête à la pièce)" value={prm.screwMargin} min={0} onChange={set('screwMargin')} />
            <div className="flex items-center justify-between gap-2 text-sm" title="Vide = auto : Ø tête + 2 × marge vis. Le centre de la vis reste à Ø/2 des contours, et l'emprise reste dans le brut.">
              <span className="min-w-0 flex-1">Emprise d’une vis (Ø, mm)</span>
              <span className="flex w-28">
                <OptNumberInput
                  label="Emprise d’une vis (Ø, mm)"
                  value={prm.screwFootprint ?? undefined}
                  placeholder={`auto ${+(prm.headDiameter + 2 * prm.screwMargin).toFixed(2)}`}
                  onChange={(n) => onChange((p) => ({ ...p, params: { ...p.params, screwFootprint: n !== undefined && n > 0 ? n : null } }))}
                />
              </span>
              <span className="w-7 text-xs text-c-muted">mm</span>
            </div>
            <Field label="Marge au bord du brut" value={prm.edgeMargin} min={0} onChange={set('edgeMargin')} />
            <Field label="Vis minimum au total" unit="" value={prm.minTotal} min={0} step={1} onChange={set('minTotal')} />
            <Field label="Vis minimum par quart" unit="" value={prm.minPerQuadrant} min={0} step={1} onChange={set('minPerQuadrant')} />
          </Section>
          <Section title="Machine">
            <p className="text-xs text-c-muted">Plus grand brut que la machine accepte (course X × Y). Sans cette limite la recherche donne des bruts absurdes.</p>
            <Field label="Brut max X" value={prm.maxW} min={1} onChange={set('maxW')} />
            <Field label="Brut max Y" value={prm.maxH} min={1} onChange={set('maxH')} />
          </Section>
          <Section title="Brut">
            <button className="tbtn self-start" disabled={busy || project.instances.length === 0} onClick={onMinimum}>
              Brut minimum
            </button>
            <p className="text-xs text-c-muted">Cherche le plus petit brut pour l’agencement actuel (déplace les pièces au besoin).</p>
            <p className="text-sm font-semibold">Brut forcé</p>
            <Field label="Brut X" value={r?.x ?? 0} onChange={(n) => setRect({ x: n })} />
            <Field label="Brut Y" value={r?.y ?? 0} onChange={(n) => setRect({ y: n })} />
            <Field label="Brut largeur" value={r?.w ?? 0} min={1} onChange={(n) => setRect({ w: n })} />
            <Field label="Brut hauteur" value={r?.h ?? 0} min={1} onChange={(n) => setRect({ h: n })} />
            <div className="flex flex-wrap gap-1">
              {!r && (
                <button className="tbtn" disabled={!bbox} onClick={() => setRect({})}>
                  Créer depuis les pièces
                </button>
              )}
              <button className="tbtn" disabled={project.disabledScrews.length === 0} onClick={() => onChange((p) => ({ ...p, disabledScrews: [] }))}>
                Réactiver toutes les vis
              </button>
            </div>
            <p className="text-xs text-c-muted">Clique un trou sur le plan pour retirer ou remettre une vis.</p>
            {turn}
          </Section>
        </>
      ) : (
        <Section title="Sans grille">
          <Field label="Marge des brides" value={prm.clampMargin} min={0} onChange={set('clampMargin')} />
          <Field label="Référence X" value={prm.refX} onChange={set('refX')} />
          <Field label="Référence Y" value={prm.refY} onChange={set('refY')} />
          <button className="tbtn self-start" disabled={project.instances.length === 0} onClick={onSnap}>
            Caler sur la référence
          </button>
          <p className="text-xs text-c-muted">Le coin avant gauche du brut va sur le point de référence.</p>
          {turn}
        </Section>
      )}
    </div>
  );
}
