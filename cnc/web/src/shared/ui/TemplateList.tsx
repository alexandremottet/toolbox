import { useState } from 'react';
import type { Template } from '@toolbox/cnc-core';
import { ConfirmButton } from './ConfirmButton';

interface Props {
  templates: Template[];
  onOpen: (t: Template) => void;
  onRename: (id: string, name: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onPublish?: (id: string) => void;
  onExport?: (t: Template) => void;
  empty?: string;
}

export function TemplateList({ templates, onOpen, onRename, onDuplicate, onDelete, onPublish, onExport, empty = 'Aucun modèle.' }: Props) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const [name, setName] = useState('');
  if (templates.length === 0) return <p className="text-sm text-c-muted">{empty}</p>;
  const commit = (id: string) => {
    if (name.trim()) onRename(id, name.trim());
    setRenaming(null);
  };
  return (
    <ul className="panel flex flex-col">
      {templates.map((t) => (
        <li key={t.id} className="row flex flex-wrap items-center gap-2 px-3 py-1.5">
          {renaming === t.id ? (
            <form
              className="flex flex-1 gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                commit(t.id);
              }}
            >
              <input autoFocus className="tfield flex-1" aria-label="Nouveau nom" value={name} onChange={(e) => setName(e.target.value)} />
              <button className="tbtn-accent" type="submit">
                OK
              </button>
              <button className="tbtn" type="button" onClick={() => setRenaming(null)}>
                Annuler
              </button>
            </form>
          ) : (
            <>
              <button className="min-w-0 flex-1 cursor-pointer text-left" onClick={() => onOpen(t)} aria-label={`Ouvrir ${t.name}`}>
                <div className="truncate font-medium">{t.name}</div>
                <div className="truncate text-xs text-c-muted">
                  {t.graph.nodes.length} blocs{t.description ? ` · ${t.description}` : ''}
                </div>
              </button>
              <div className="flex flex-wrap gap-1.5">
                <button className="tbtn" onClick={() => onOpen(t)}>
                  Ouvrir
                </button>
                <button
                  className="tbtn"
                  onClick={() => {
                    setRenaming(t.id);
                    setName(t.name);
                  }}
                >
                  Renommer
                </button>
                <button className="tbtn" onClick={() => onDuplicate(t.id)}>
                  Dupliquer
                </button>
                {onExport && (
                  <button className="tbtn" onClick={() => onExport(t)}>
                    Exporter le programme
                  </button>
                )}
                {onPublish && (
                  <button className="tbtn" onClick={() => onPublish(t.id)}>
                    Publier dans la bibliothèque
                  </button>
                )}
                <ConfirmButton danger question={`Supprimer « ${t.name} » ?`} onConfirm={() => onDelete(t.id)}>
                  Supprimer
                </ConfirmButton>
              </div>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
