import { useState, type FormEvent } from 'react';
import { groupTemplate } from '@toolbox/cnc-core';
import { useData } from '../../shared/data';
import { toolsOf, useNc, type NcFile } from '../../shared/nc';
import { useToast } from '../../shared/ui/Toast';

interface Props {
  /** Checked files, in the order they were checked: the order they will run. */
  picked: NcFile[];
  onClear: () => void;
  onCreated: (templateId: string) => void;
}

/** Makes one program out of the checked files; it lands in the library, where its blocks can be edited. */
export function GroupBar({ picked, onClear, onCreated }: Props) {
  const { update } = useData();
  const { files } = useNc();
  const toast = useToast();
  const [name, setName] = useState('');
  if (picked.length === 0) return null;
  const create = (e: FormEvent) => {
    e.preventDefault();
    const t = groupTemplate(
      name.trim() || 'Programme groupé',
      picked.map((f) => ({ name: f.name, tools: toolsOf(f, files) })),
    );
    update((d) => ({ ...d, library: [...d.library, t] }));
    toast(`Programme « ${t.name} » créé dans la bibliothèque`);
    setName('');
    onClear();
    onCreated(t.id);
  };
  return (
    <form className="panel flex flex-wrap items-center gap-2 p-2" aria-label="Grouper les fichiers" onSubmit={create}>
      <span className="text-sm">
        {picked.length} fichier{picked.length > 1 ? 's' : ''} : {picked.map((f) => f.name).join(' → ')}
      </span>
      <input className="tfield ml-auto w-48" aria-label="Nom du programme" placeholder="Nom du programme" value={name} onChange={(e) => setName(e.target.value)} />
      <button className="tbtn-accent" type="submit" disabled={picked.length < 2}>
        Créer un programme
      </button>
      <button className="tbtn" type="button" onClick={onClear}>
        Annuler
      </button>
    </form>
  );
}
