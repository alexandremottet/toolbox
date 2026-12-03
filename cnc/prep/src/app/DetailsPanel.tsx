import type { GaugeResult } from '@toolbox/cnc-stock';
import type { PrepProject } from '../shared/data';
import { CORNER_LABEL, type Derived, jigCorner, layoutDxf } from '../shared/prep';
import { Section, downloadText, safeName } from '../shared/ui';

interface Props {
  project: PrepProject;
  d: Derived;
  gauge: GaugeResult | null;
  busy: boolean;
  message: string;
}

const Q: [string, 'tl' | 'tr' | 'bl' | 'br'][] = [
  ['Arrière gauche', 'tl'],
  ['Arrière droit', 'tr'],
  ['Avant gauche', 'bl'],
  ['Avant droit', 'br'],
];

export function DetailsPanel({ project, d, gauge, busy, message }: Props) {
  const grid = project.stockMode === 'grid';
  const bw = d.bbox ? d.bbox.maxX - d.bbox.minX : 0;
  const bh = d.bbox ? d.bbox.maxY - d.bbox.minY : 0;
  const tooBig = d.stock && grid && (d.stock.w > project.params.maxW + 1e-6 || d.stock.h > project.params.maxH + 1e-6);
  return (
    <div className="flex flex-col gap-3" aria-label="Détails">
      {busy && (
        <p className="panel p-2 text-c-accent" role="status">
          Calcul en cours…
        </p>
      )}
      {message && !busy && (
        <p className="panel p-2 text-c-warn" role="alert">
          {message}
        </p>
      )}
      <Section title="Résumé">
        <dl className="grid grid-cols-[1fr_auto] gap-x-2 text-sm">
          <dt>Pièces placées</dt>
          <dd data-testid="count-instances">{d.instances.length}</dd>
          {d.parked.length > 0 && (
            <>
              <dt>Pièces hors brut</dt>
              <dd data-testid="count-parked">{d.parked.length}</dd>
            </>
          )}
          {d.bbox && (
            <>
              <dt>Boîte des pièces</dt>
              <dd data-testid="bbox-size">
                {bw.toFixed(1)} × {bh.toFixed(1)} mm
              </dd>
            </>
          )}
          {d.stock && (
            <>
              <dt>Brut</dt>
              <dd data-testid="stock-size">
                {d.stock.w.toFixed(1)} × {d.stock.h.toFixed(1)} × {project.params.thickness} mm
              </dd>
              <dt>Position du brut</dt>
              <dd>
                ({d.stock.x.toFixed(1)}, {d.stock.y.toFixed(1)})
              </dd>
            </>
          )}
          {grid && d.stock && (
            <>
              <dt>Vis retenues</dt>
              <dd data-testid="count-screws">{d.chosen.length}</dd>
            </>
          )}
        </dl>
        {d.quadrants && (
          <dl className="grid grid-cols-[1fr_auto] gap-x-2 border-t border-c-line pt-1 text-xs text-c-muted">
            {Q.map(([l, k]) => (
              <div key={k} className="contents">
                <dt>{l}</dt>
                <dd>{d.quadrants![k]} vis</dd>
              </div>
            ))}
          </dl>
        )}
        {tooBig && <p className="text-xs text-c-warn">Le brut dépasse la course machine ({project.params.maxW} × {project.params.maxH} mm).</p>}
      </Section>
      {d.stock && (
        <Section title="Export CAO / FAO">
          <button className="tbtn self-start" onClick={() => downloadText(`${safeName(project.name)}-agencement.dxf`, layoutDxf(project, d), 'application/dxf')}>
            DXF de l’agencement
          </button>
          <p className="text-xs text-c-muted">
            Brut, vis, pièces et un repère par pièce, en mm. {grid ? `X0 Y0 = coin ${CORNER_LABEL[jigCorner(project)]} du brut, le 0 0 du travail (même origine que le pointage). Dans Fusion : origine du setup sur ce coin du brut, Z0 sur le dessus.` : 'X0 Y0 = origine du plan.'} Le
            repère est l’origine du DXF de la pièce : tourner le corps de R autour de son origine, puis le déplacer en X, Y.
          </p>
        </Section>
      )}
      {(grid || project.layoutMode === 'manual') && (
        <Section title={project.layoutMode === 'manual' ? 'Alertes' : 'Contrôle des vis'}>
          {grid && project.fixing.kind !== 'full' && project.layoutMode !== 'manual' && (
            <p className="text-xs text-c-muted" data-testid="fixing-label">
              {project.fixing.label || (project.fixing.kind === 'none' ? 'Sans vis, patron + sauterelles' : 'Grille, peu de vis')}
            </p>
          )}
          {!d.stock && project.layoutMode !== 'manual' ? (
            <p className="text-c-muted">Pas de brut.</p>
          ) : d.violations.length === 0 ? (
            <p className="text-c-idle" data-testid="no-violation">
              {project.layoutMode === 'manual' ? 'Aucune alerte.' : project.fixing.kind === 'none' ? 'Pièces hors de la zone de bridage.' : 'Vis conformes aux règles.'}
            </p>
          ) : (
            <ul className="flex flex-col gap-1" aria-label="Violations">
              {d.violations.map((v, i) => (
                <li key={`${v.kind}${i}`} className="text-xs text-c-alarm">
                  {v.message}
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}
      {gauge && gauge.warnings.length > 0 && (
        <Section title="Patron">
          <ul className="flex flex-col gap-1">
            {gauge.warnings.map((w) => (
              <li key={w} className="text-xs text-c-warn">
                {w}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
