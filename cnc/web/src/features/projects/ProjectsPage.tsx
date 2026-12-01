import { useRef, useState } from 'react';
import { downloadText } from '@toolbox/platform';
import { cloneTemplate, exportProjectFile, importProject, newProject, parseProjectFile, newTemplate, resolveOptions, withOption, type CncData, type Project, type Template } from '@toolbox/cnc-core';
import { useData } from '../../shared/data';
import { useToast } from '../../shared/ui/Toast';
import { ConfirmButton } from '../../shared/ui/ConfirmButton';
import { TemplateList } from '../../shared/ui/TemplateList';
import { MachineOptionRows } from '../../shared/ui/MachineOptionRows';

interface Props {
  projectId?: string;
  onSelect: (id?: string) => void;
  onOpenTemplate: (projectId: string, templateId: string) => void;
}

const patchProject = (d: CncData, id: string, fn: (p: Project) => Project): CncData => ({
  ...d,
  projects: d.projects.map((p) => (p.id === id ? { ...fn(p), updatedAt: Date.now() } : p)),
});

function ProjectView({ project, onBack, onOpenTemplate }: { project: Project; onBack: () => void; onOpenTemplate: Props['onOpenTemplate'] }) {
  const { data, update } = useData();
  const [libId, setLibId] = useState('');
  const edit = (fn: (p: Project) => Project) => update((d) => patchProject(d, project.id, fn));
  const setTemplates = (fn: (l: Template[]) => Template[]) => edit((p) => ({ ...p, templates: fn(p.templates) }));
  const add = (t: Template) => {
    setTemplates((l) => [...l, t]);
    onOpenTemplate(project.id, t.id);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <button className="tbtn" onClick={onBack}>
          ← Projets
        </button>
        <input
          className="tfield min-w-0 flex-1 text-lg font-semibold"
          aria-label="Nom du projet"
          value={project.name}
          onChange={(e) => edit((p) => ({ ...p, name: e.target.value }))}
        />
        <button className="tbtn" onClick={() => downloadText(`${project.name || 'projet'}.cncproj.json`, exportProjectFile(project), 'application/json')}>
          Exporter le projet
        </button>
      </div>
      <label className="panel flex flex-col gap-1 p-3 text-sm">
        <span className="font-semibold">Notes</span>
        <textarea className="tfield min-h-24" value={project.notes} onChange={(e) => edit((p) => ({ ...p, notes: e.target.value }))} />
      </label>
      <section className="panel flex flex-col gap-3 p-3 pt-0" aria-label="Options machine du projet">
        <h2 className="panel-header -mx-3">Options machine</h2>
        <MachineOptionRows
          level="project"
          resolved={resolveOptions(data.settings, project)}
          onChange={(k, v) =>
            edit((p) => {
              const options = withOption(p.options, k, v);
              const { options: _drop, ...rest } = p;
              return Object.keys(options).length ? { ...rest, options } : rest;
            })
          }
        />
      </section>
      <section className="panel flex flex-col gap-3 p-3 pt-0" aria-label="Modèles du projet">
        <h2 className="panel-header -mx-3">Modèles</h2>
        <div className="flex flex-wrap items-center gap-2">
          <button className="tbtn-accent" onClick={() => add(newTemplate('Nouveau modèle'))}>
            Nouveau modèle vierge
          </button>
          <select className="tfield" aria-label="Modèle de la bibliothèque" value={libId} onChange={(e) => setLibId(e.target.value)}>
            <option value="">Depuis la bibliothèque…</option>
            {data.library.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <button
            className="tbtn"
            disabled={!libId}
            onClick={() => {
              const src = data.library.find((t) => t.id === libId);
              if (src) add(cloneTemplate(src));
              setLibId('');
            }}
          >
            Copier
          </button>
        </div>
        <TemplateList
          templates={project.templates}
          onOpen={(t) => onOpenTemplate(project.id, t.id)}
          onRename={(id, name) => setTemplates((l) => l.map((t) => (t.id === id ? { ...t, name, updatedAt: Date.now() } : t)))}
          onDuplicate={(id) =>
            setTemplates((l) => {
              const src = l.find((t) => t.id === id);
              return src ? [...l, cloneTemplate(src, `${src.name} (copie)`)] : l;
            })
          }
          onDelete={(id) => setTemplates((l) => l.filter((t) => t.id !== id))}
          onPublish={(id) => {
            const src = project.templates.find((t) => t.id === id);
            if (src) update((d) => ({ ...d, library: [...d.library, cloneTemplate(src)] }));
          }}
          empty="Aucun modèle dans ce projet."
        />
      </section>
    </div>
  );
}

export function ProjectsPage({ projectId, onSelect, onOpenTemplate }: Props) {
  const { data, update } = useData();
  const [name, setName] = useState('');
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const project = data.projects.find((p) => p.id === projectId);
  if (project) return <ProjectView project={project} onBack={() => onSelect(undefined)} onOpenTemplate={onOpenTemplate} />;

  const create = () => {
    const p = newProject(name.trim() || 'Nouveau projet');
    update((d) => ({ ...d, projects: [...d.projects, p] }));
    setName('');
    onSelect(p.id);
  };

  const importFile = async (file: File) => {
    try {
      const p = parseProjectFile(await file.text());
      const replaced = data.projects.some((x) => x.id === p.id);
      update((d) => importProject(d, p));
      toast(replaced ? 'Projet remplacé' : 'Projet importé');
    } catch (e) {
      toast(`Erreur : ${String((e as Error)?.message ?? e)}`);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <form
        className="panel flex flex-wrap items-center gap-2 p-2"
        onSubmit={(e) => {
          e.preventDefault();
          create();
        }}
      >
        <input className="tfield min-w-0 flex-1" aria-label="Nom du nouveau projet" placeholder="Nom du projet" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="tbtn-accent" type="submit">
          Nouveau projet
        </button>
        <button className="tbtn" type="button" onClick={() => fileRef.current?.click()}>
          Importer un projet…
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          aria-label="Fichier projet"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void importFile(f);
          }}
        />
      </form>
      {data.projects.length === 0 && <p className="text-sm text-c-muted">Aucun projet. Créez-en un pour y regrouper vos modèles.</p>}
      <ul className="panel flex flex-col">
        {data.projects.map((p) => (
          <li key={p.id} className="row flex flex-wrap items-center gap-2 px-3 py-1.5">
            <button className="min-w-0 flex-1 cursor-pointer text-left" onClick={() => onSelect(p.id)} aria-label={`Ouvrir le projet ${p.name}`}>
              <div className="truncate font-medium">{p.name}</div>
              <div className="text-xs text-c-muted">
                {p.templates.length} modèle{p.templates.length > 1 ? 's' : ''}
              </div>
            </button>
            <ConfirmButton danger question={`Supprimer le projet « ${p.name} » ?`} onConfirm={() => update((d) => ({ ...d, projects: d.projects.filter((x) => x.id !== p.id) }))}>
              Supprimer
            </ConfirmButton>
          </li>
        ))}
      </ul>
    </div>
  );
}
