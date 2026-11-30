import { PROGRAM_FILE_EXT } from '@toolbox/cnc-core';
import type { Screw } from '@toolbox/cnc-stock';
import { MAX_OVERSHOOT, clampDepth, type Rect } from '@toolbox/cnc-stock';
import type { PrepProject } from '../../shared/data';
import { buildPointing, compileNc, pointingAnchor, pointingKey, pointingProgramFile, stockCornerFromAnchor } from '../../shared/prep';
import { ConfirmButton, Field, Section, downloadText, safeName } from '../../shared/ui';

const fmt = (n: number): string => String(Math.round(n * 100) / 100);
const sign = (n: number): string => (n > 0 ? `+${n}` : String(n));

interface Props {
  project: PrepProject;
  screws: Screw[];
  stock: Rect | null;
  onChange: (fn: (p: PrepProject) => PrepProject) => void;
  onEdit: (templateId: string) => void;
}

export function PointingPanel({ project, screws, stock, onChange, onEdit }: Props) {
  const pt = project.pointing;
  const tpl = project.templates.find((t) => t.id === pt.templateId);
  const anchor = pointingAnchor(project, stock);
  const sig = pointingKey(screws, anchor);
  const pitch = project.params.pitch;
  const corner = stockCornerFromAnchor(project, stock);
  const holes = screws
    .map((s) => ({ i: Math.round((s.x - anchor.x) / pitch), j: Math.round((s.y - anchor.y) / pitch) }))
    .sort((a, b) => a.j - b.j || a.i - b.i);
  const stale = !!tpl && pt.sourceKey !== sig;
  const maxDepth = project.params.thickness + MAX_OVERSHOOT;
  const setP = (patch: Partial<typeof pt>) => onChange((p) => ({ ...p, pointing: { ...p.pointing, ...patch } }));

  const generate = () => {
    const t = buildPointing(project, screws, anchor);
    onChange((p) => ({
      ...p,
      templates: [...p.templates.filter((x) => x.id !== p.pointing.templateId), t],
      pointing: { ...p.pointing, templateId: t.id, sourceKey: sig, generatedAt: Date.now() },
    }));
  };

  if (project.stockMode !== 'grid') return <Section title="Programme de pointage">Pas de pointage sans grille : il n’y a pas de vis à percer.</Section>;

  if (screws.length === 0)
    return (
      <Section title="Programme de pointage">
        <p className="text-sm" data-testid="no-pointing">
          Aucun pointage : pas de vis.
        </p>
        <p className="text-xs text-c-muted">
          {project.fixing.kind === 'none' ? 'Le brut est calé par le patron (vissé sur la grille) et tenu par les sauterelles.' : 'Ajoute des vis pour générer le programme de perçage.'}
        </p>
      </Section>
    );

  const nc = tpl ? compileNc(tpl) : null;
  return (
    <div className="flex flex-col gap-3">
      <Section title="Programme de pointage">
        <p className="text-sm" data-testid="pointing-count">{screws.length} vis à percer.</p>
        <p className="text-xs text-c-muted">Clique une vis sur le plan pour l’enlever ou la remettre (pointillé = non percée).</p>
        <Field
          label="Profondeur depuis le haut du brut"
          value={pt.depth}
          min={0.1}
          max={maxDepth}
          step={0.1}
          onChange={(n) => setP({ depth: clampDepth(n, project.params.thickness) })}
          hint={`Pointage puis perçage à la main. Max ${maxDepth} mm (épaisseur + ${MAX_OVERSHOOT} mm, pas de martyr)`}
        />
        <Field label="Ø perçage" value={pt.drillDiameter} min={0.5} onChange={(n) => setP({ drillDiameter: n })} />
        <Field label="Trou de l’angle du patron, colonne" unit="" value={pt.refI} step={1} onChange={(n) => setP({ refI: Math.round(n) })} />
        <Field label="Trou de l’angle du patron, rangée" unit="" value={pt.refJ} step={1} onChange={(n) => setP({ refJ: Math.round(n) })} />
        <p className="text-xs text-c-muted">
          Origine (cercle rouge) : le trou à l’angle du patron, au croisement de sa colonne et de sa rangée de vis, patron posé ou non. Dans l’appli CNC : aller sur le trou {pt.refI}·{pt.refJ}, y définir
          l’origine pièce X Y (Z sur le dessus du brut), puis lancer le pointage. Le programme ne touche pas à l’origine.
        </p>
        {corner && (
          <p className="text-xs" data-testid="stock-corner">
            Coin du brut (angle du patron) : X{fmt(corner.x)} Y{fmt(corner.y)} depuis l’origine. Dans l’appli CNC, « Aller à » X{fmt(corner.x)} Y{fmt(corner.y)} pour le voir.
          </p>
        )}
        <p className="text-xs" data-testid="pointing-holes">
          Vis, en trous depuis l’origine : {holes.map((h) => `${sign(h.i)}·${sign(h.j)}`).join('  ')}
        </p>
        {tpl ? (
          <ConfirmButton className="tbtn self-start" question="Remplacer le programme (modifications perdues) ?" onConfirm={generate}>
            Régénérer le programme de pointage
          </ConfirmButton>
        ) : (
          <button className="tbtn-accent self-start" disabled={screws.length === 0} onClick={generate}>
            Générer le programme de pointage
          </button>
        )}
        {stale && <p className="text-xs text-c-warn" role="alert">Les vis ou le patron ont changé depuis la génération du programme.</p>}
      </Section>
      {tpl && (
        <Section title="Programme généré">
          <p className="text-sm font-semibold">{tpl.name}</p>
          <p className="text-xs text-c-muted">{tpl.description}</p>
          {nc && nc.errors.length > 0 && <p className="text-xs text-c-alarm">Erreurs : {nc.errors.join(' ; ')}</p>}
          <div className="flex flex-wrap gap-1">
            <button className="tbtn" onClick={() => onEdit(tpl.id)}>
              Éditer le programme
            </button>
            <button className="tbtn" disabled={!nc || nc.errors.length > 0} onClick={() => nc && downloadText(`${safeName(project.name)}-pointage.nc`, nc.gcode)}>
              Télécharger le .nc
            </button>
            <button
              className="tbtn"
              onClick={() => downloadText(`${safeName(project.name)}-pointage${PROGRAM_FILE_EXT}`, pointingProgramFile(project, tpl, screws, stock), 'application/json')}
            >
              Exporter le pointage
            </button>
          </div>
        </Section>
      )}
    </div>
  );
}
