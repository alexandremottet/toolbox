import { PROGRAM_FILE_EXT } from '@toolbox/cnc-core';
import type { Screw } from '@toolbox/cnc-stock';
import { MAX_OVERSHOOT, clampDepth, type Rect } from '@toolbox/cnc-stock';
import type { PrepProject } from '../../shared/data';
import { buildPointing, compileNc, pointingProgramFile, screwsSignature } from '../../shared/prep';
import { ConfirmButton, Field, Section, downloadText, safeName } from '../../shared/ui';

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
  const sig = screwsSignature(screws);
  const stale = !!tpl && pt.sourceKey !== sig;
  const maxDepth = project.params.thickness + MAX_OVERSHOOT;
  const setP = (patch: Partial<typeof pt>) => onChange((p) => ({ ...p, pointing: { ...p.pointing, ...patch } }));

  const generate = () => {
    const t = buildPointing(project, screws);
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
        <Field label="Trou de référence i (holeX)" unit="" value={pt.refI} step={1} onChange={(n) => setP({ refI: Math.round(n) })} />
        <Field label="Trou de référence j (holeY)" unit="" value={pt.refJ} step={1} onChange={(n) => setP({ refJ: Math.round(n) })} />
        <p className="text-xs text-c-muted">Le trou (0, 0) du plan est le trou de référence. Dans l’appli CNC, saisir holeX = {pt.refI} et holeY = {pt.refJ} au lancement.</p>
        {tpl ? (
          <ConfirmButton className="tbtn self-start" question="Remplacer le programme (modifications perdues) ?" onConfirm={generate}>
            Régénérer le programme de pointage
          </ConfirmButton>
        ) : (
          <button className="tbtn-accent self-start" disabled={screws.length === 0} onClick={generate}>
            Générer le programme de pointage
          </button>
        )}
        {stale && <p className="text-xs text-c-warn" role="alert">Les vis ont changé depuis la génération du programme.</p>}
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
