import { deletePointing, formatNumber, pointingEdited, type Template } from '@toolbox/cnc-core';
import { useData } from '../../shared/data';
import { downloadProgram, useProgramImport } from '../../shared/programs';
import { ConfirmButton } from '../../shared/ui/ConfirmButton';

const date = (ms: number) => new Date(ms).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });

export function PointingsPage({ onOpenTemplate }: { onOpenTemplate: (templateId: string) => void }) {
  const { data, update } = useData();
  const imp = useProgramImport();

  const details = (t: Template) => {
    const m = data.pointingMeta[t.id];
    const parts = [
      t.origin ? `Prépa : ${t.origin.projectName || 'sans nom'}, généré le ${date(t.origin.generatedAt)}` : 'Origine inconnue',
      m ? `brut ${formatNumber(m.stock.w)}×${formatNumber(m.stock.h)} mm` : null,
      m ? `${m.screws.length} vis` : null,
      m ? `holeX ${m.refHole.i} · holeY ${m.refHole.j}` : null,
    ];
    return parts.filter(Boolean).join(' · ');
  };

  return (
    <section className="panel flex flex-col gap-3 p-3 pt-0" aria-label="Pointages">
      <div className="panel-header -mx-3 !h-9 normal-case">
        <h2 className="text-[11px] font-semibold uppercase tracking-wide">Programmes de pointage</h2>
        <button className="tbtn-accent ml-auto normal-case tracking-normal" onClick={imp.pick}>
          Importer un pointage…
        </button>
        {imp.input}
      </div>
      <p className="text-xs text-c-muted">Générés dans Prépa CNC (étape Pointage, « Exporter le pointage »). Réimporter un pointage non modifié le remplace.</p>
      {data.pointings.length === 0 ? (
        <p className="text-sm text-c-muted">Aucun pointage.</p>
      ) : (
        <ul className="panel flex flex-col">
          {data.pointings.map((t) => (
            <li key={t.id} className="row flex flex-wrap items-center gap-2 px-3 py-1.5" data-testid="pointing-row">
              <button className="min-w-0 flex-1 cursor-pointer text-left" onClick={() => onOpenTemplate(t.id)} aria-label={`Ouvrir ${t.name}`}>
                <div className="truncate font-medium">
                  {t.name}
                  {pointingEdited(t) && <span className="ml-2 text-xs text-c-muted">modifié</span>}
                </div>
                <div className="truncate text-xs text-c-muted">{details(t)}</div>
              </button>
              <div className="flex flex-wrap gap-1.5">
                <button className="tbtn" onClick={() => onOpenTemplate(t.id)}>
                  Ouvrir
                </button>
                <button className="tbtn" onClick={() => downloadProgram(t, data.pointingMeta[t.id])}>
                  Exporter le programme
                </button>
                <ConfirmButton danger question={`Supprimer « ${t.name} » ?`} onConfirm={() => update((d) => deletePointing(d, t.id))}>
                  Supprimer
                </ConfirmButton>
              </div>
            </li>
          ))}
        </ul>
      )}
      {imp.dialog}
    </section>
  );
}
