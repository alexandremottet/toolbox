import { useRef, useState } from 'react';
import { exportAll, exportProject, mergeProject, newPrepProject, parseAll, parseProject, useData, type PrepData } from '../../shared/data';
import { ConfirmButton, downloadText, safeName, useToast } from '../../shared/ui';

interface Props {
  onOpen: (id: string) => void;
  onCompare?: (a: string, b: string) => void;
}

export function ProjectsPage({ onOpen, onCompare }: Props) {
  const { data, update, patch } = useData();
  const toast = useToast();
  const [name, setName] = useState('');
  const [picking, setPicking] = useState(false);
  const gridIds = data.projects.filter((p) => p.stockMode === 'grid').map((p) => p.id);
  const [pa, setPa] = useState('');
  const [pb, setPb] = useState('');
  const [pending, setPending] = useState<PrepData | null>(null);
  const allFile = useRef<HTMLInputElement>(null);
  const oneFile = useRef<HTMLInputElement>(null);

  const create = () => {
    const p = newPrepProject(name.trim() || 'Nouvelle prépa');
    update((d) => ({ ...d, projects: [...d.projects, p] }));
    setName('');
    onOpen(p.id);
  };
  const startCompare = () => {
    setPa(gridIds[0] ?? '');
    setPb(gridIds[1] ?? '');
    setPicking(true);
  };
  const readFile = async (input: HTMLInputElement | null, fn: (text: string) => void) => {
    const f = input?.files?.[0];
    if (input) input.value = '';
    if (!f) return;
    try {
      fn(await f.text());
    } catch (e) {
      toast(`Import impossible : ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  const gridProjects = data.projects.filter((p) => p.stockMode === 'grid');

  return (
    <div className="flex flex-col gap-3">
      <div className="panel flex flex-wrap items-center gap-2 p-3">
        <input
          className="tfield min-w-0 flex-1"
          aria-label="Nom du nouveau projet"
          placeholder="Nom de la prépa (ex. 4 lapins)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && create()}
        />
        <button className="tbtn-accent" onClick={create}>
          Nouveau projet
        </button>
        {onCompare && (
          <button className="tbtn" disabled={gridIds.length < 2} title="Deux projets en mode grille" onClick={startCompare}>
            Comparer…
          </button>
        )}
      </div>
      {picking && onCompare && (
        <div className="panel flex flex-wrap items-center gap-2 p-3" aria-label="Choix des projets à comparer">
          <select className="tfield" aria-label="Projet A" value={pa} onChange={(e) => setPa(e.target.value)}>
            {gridProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select className="tfield" aria-label="Projet B" value={pb} onChange={(e) => setPb(e.target.value)}>
            {gridProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button className="tbtn-accent" disabled={!pa || !pb || pa === pb} onClick={() => onCompare(pa, pb)}>
            Comparer
          </button>
          <button className="tbtn" onClick={() => setPicking(false)}>
            Annuler
          </button>
        </div>
      )}
      {data.projects.length === 0 ? (
        <p className="text-c-muted">Aucune prépa. Crée un projet pour importer des pièces et préparer le brut.</p>
      ) : (
        <ul className="panel flex flex-col" aria-label="Projets">
          {data.projects.map((p) => (
            <li key={p.id} className="row flex flex-wrap items-center gap-2 p-2">
              <input className="tfield min-w-0 flex-1 font-semibold" aria-label={`Nom de ${p.name}`} value={p.name} onChange={(e) => patch(p.id, (q) => ({ ...q, name: e.target.value }))} />
              <span className="text-xs text-c-muted">
                {p.parts.length} pièce(s), {p.instances.length} placée(s), {p.templates.length} programme(s)
              </span>
              <button className="tbtn-accent" onClick={() => onOpen(p.id)} aria-label={`Ouvrir ${p.name}`}>
                Ouvrir
              </button>
              <button className="tbtn" aria-label={`Exporter le projet ${p.name}`} onClick={() => downloadText(`${safeName(p.name)}.prepa.json`, exportProject(p), 'application/json')}>
                Exporter le projet (prépa)
              </button>
              <ConfirmButton danger className="tbtn-danger" question={`Supprimer ${p.name} ?`} onConfirm={() => update((d) => ({ ...d, projects: d.projects.filter((x) => x.id !== p.id) }))}>
                Supprimer
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}
      <div className="panel flex flex-wrap items-center gap-2 p-3" aria-label="Sauvegarde">
        <button className="tbtn" onClick={() => downloadText('cnc-prep-data.json', exportAll(data), 'application/json')}>
          Exporter tout
        </button>
        <button className="tbtn" onClick={() => allFile.current?.click()}>
          Importer tout…
        </button>
        <button className="tbtn" onClick={() => oneFile.current?.click()}>
          Importer un projet…
        </button>
        <input ref={allFile} type="file" accept=".json,application/json" className="hidden" aria-label="Fichier de sauvegarde" onChange={(e) => void readFile(e.currentTarget, (t) => setPending(parseAll(t)))} />
        <input
          ref={oneFile}
          type="file"
          accept=".json,application/json"
          className="hidden"
          aria-label="Fichier de projet"
          onChange={(e) =>
            void readFile(e.currentTarget, (t) => {
              const p = parseProject(t);
              update((d) => mergeProject(d, p));
              toast(`Projet « ${p.name} » importé.`);
            })
          }
        />
        {pending && (
          <span className="inline-flex flex-wrap items-center gap-1.5 bg-c-hover px-2 py-0.5 text-sm" role="alertdialog" aria-label="Remplacer toutes les données ?">
            <span>Remplacer toutes les données ({pending.projects.length} projet(s)) ?</span>
            <button
              className="tbtn-danger"
              onClick={() => {
                const d = pending;
                setPending(null);
                update(() => d);
              }}
            >
              Oui
            </button>
            <button className="tbtn" onClick={() => setPending(null)}>
              Non
            </button>
          </span>
        )}
      </div>
    </div>
  );
}
