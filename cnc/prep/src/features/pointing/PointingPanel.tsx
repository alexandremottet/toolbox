import { PROGRAM_FILE_EXT } from '@toolbox/cnc-core';
import type { Screw } from '@toolbox/cnc-stock';
import { MAX_OVERSHOOT, clampDepth, type Rect } from '@toolbox/cnc-stock';
import type { PrepProject } from '../../shared/data';
import { CORNER_LABEL, buildPointing, jigCorner, compileNc, pointingAnchor, pointingKey, pointingProgramFile, refHoleOf, workZero } from '../../shared/prep';
import { ConfirmButton, Field, OptField, Section, downloadText, safeName } from '../../shared/ui';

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
  const zero = workZero(project, stock);
  const ref = refHoleOf(project, stock);
  const sig = pointingKey(screws, zero, pt);
  const pitch = project.params.pitch;
  const offset = { x: zero.x - anchor.x, y: zero.y - anchor.y };
  const holes = screws
    .map((s) => ({ i: Math.round((s.x - anchor.x) / pitch), j: Math.round((s.y - anchor.y) / pitch) }))
    .sort((a, b) => a.j - b.j || a.i - b.i);
  const stale = !!tpl && pt.sourceKey !== sig;
  const maxDepth = project.params.thickness + MAX_OVERSHOOT;
  const setP = (patch: Partial<typeof pt>) => onChange((p) => ({ ...p, pointing: { ...p.pointing, ...patch } }));
  const drill = screws.length > 0;

  const generate = () => {
    const t = buildPointing(project, screws, zero);
    onChange((p) => ({
      ...p,
      templates: [...p.templates.filter((x) => x.id !== p.pointing.templateId), t],
      pointing: { ...p.pointing, templateId: t.id, sourceKey: sig, generatedAt: Date.now() },
    }));
  };

  if (project.stockMode !== 'grid') return <Section title="Travail">Pas de travail sans grille : le 0 0 est calé par le patron sur la grille.</Section>;
  if (!stock) return <Section title="Travail">Pas de brut.</Section>;

  const nc = tpl ? compileNc(tpl) : null;
  const exportFile = () => downloadText(`${safeName(project.name)}${PROGRAM_FILE_EXT}`, pointingProgramFile(project, tpl!, screws, stock), 'application/json');
  return (
    <div className="flex flex-col gap-3">
      <Section title="0 0 du travail">
        <p className="text-sm" data-testid="work-zero">
          Coin {CORNER_LABEL[jigCorner(project)]} du brut, calé par le patron vissé au trou {ref.i}·{ref.j} (X{fmt(offset.x)} Y{fmt(offset.y)} de ce trou).
        </p>
        <Field label="Trou du patron, colonne" unit="" value={pt.refI} step={1} onChange={(n) => setP({ refI: Math.round(n) })} />
        <Field label="Trou du patron, rangée" unit="" value={pt.refJ} step={1} onChange={(n) => setP({ refJ: Math.round(n) })} />
        <p className="text-xs text-c-muted">
          Trou de grille de l’appli CNC où visser la vis d’angle du patron (cercle rouge au coin du brut = 0 0). Dans Fusion : origine du setup sur ce coin du brut, X vers la droite, Y vers l’arrière, Z0 sur le dessus. Dans l’appli CNC : choisir ce travail puis « Aller au 0 0 du travail », rien à
          saisir ; Z par palpage.
        </p>
      </Section>
      {!drill && (
        <Section title="Pointage des vis">
          <p className="text-sm" data-testid="no-pointing">
            Aucun pointage : pas de vis.
          </p>
          <p className="text-xs text-c-muted">Le brut est calé par le patron (vissé sur la grille) et tenu par les sauterelles.</p>
        </Section>
      )}
      {drill && (
        <Section title="Pointage des vis">
          <p className="text-sm" data-testid="pointing-count">
            {screws.length} vis à percer.
          </p>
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
          <OptField label="Fin du pointage, X" value={pt.endX} onChange={(n) => setP({ endX: n })} />
          <OptField label="Fin du pointage, Y" value={pt.endY} onChange={(n) => setP({ endY: n })} />
          <p className="text-xs text-c-muted">Après le dernier trou, broche arrêtée, la mèche remonte et va à ce point (depuis le 0 0 du travail) avant la pause pour visser. Vide = elle reste au-dessus du dernier trou.</p>
          <p className="text-xs" data-testid="pointing-holes">
            Vis, en trous depuis le trou du patron : {holes.map((h) => `${sign(h.i)}·${sign(h.j)}`).join('  ')}
          </p>
        </Section>
      )}
      <Section title="Export vers l’appli CNC">
        {tpl ? (
          <ConfirmButton className="tbtn self-start" question="Remplacer le programme (modifications perdues) ?" onConfirm={generate}>
            {drill ? 'Régénérer le programme de pointage' : 'Régénérer le travail'}
          </ConfirmButton>
        ) : (
          <button className="tbtn-accent self-start" onClick={generate}>
            {drill ? 'Générer le programme de pointage' : 'Générer le travail'}
          </button>
        )}
        {stale && (
          <p className="text-xs text-c-warn" role="alert">
            Les vis, le brut, le patron ou la fin du pointage ont changé depuis la génération.
          </p>
        )}
        {tpl && (
          <>
            <p className="text-sm font-semibold">{tpl.name}</p>
            <p className="text-xs text-c-muted">{tpl.description}</p>
            {nc && nc.errors.length > 0 && <p className="text-xs text-c-alarm">Erreurs : {nc.errors.join(' ; ')}</p>}
            <div className="flex flex-wrap gap-1">
              <button className="tbtn-accent" disabled={stale} onClick={exportFile}>
                Exporter le travail
              </button>
              {drill && (
                <>
                  <button className="tbtn" onClick={() => onEdit(tpl.id)}>
                    Éditer le programme
                  </button>
                  <button className="tbtn" disabled={!nc || nc.errors.length > 0} onClick={() => nc && downloadText(`${safeName(project.name)}-pointage.nc`, nc.gcode)}>
                    Télécharger le .nc
                  </button>
                </>
              )}
            </div>
            <p className="text-xs text-c-muted">Appli CNC → Pointages → importer ce fichier. Ses fichiers .nc Fusion se joignent au travail dans le panneau Programme.</p>
          </>
        )}
      </Section>
    </div>
  );
}
