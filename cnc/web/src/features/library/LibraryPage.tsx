import { cloneTemplate, newTemplate, type Template } from '@toolbox/cnc-core';
import { useData } from '../../shared/data';
import { downloadProgram, useProgramImport } from '../../shared/programs';
import { TemplateList } from '../../shared/ui/TemplateList';

export function LibraryPage({ onOpenTemplate }: { onOpenTemplate: (templateId: string) => void }) {
  const { data, update } = useData();
  const setLib = (fn: (l: Template[]) => Template[]) => update((d) => ({ ...d, library: fn(d.library) }));
  const imp = useProgramImport();
  return (
    <section className="panel flex flex-col gap-3 p-3 pt-0" aria-label="Bibliothèque">
      <div className="panel-header -mx-3 !h-9 normal-case">
        <h2 className="text-[11px] font-semibold uppercase tracking-wide">Bibliothèque globale</h2>
        <button
          className="tbtn-accent ml-auto normal-case tracking-normal"
          onClick={() => {
            const t = newTemplate('Nouveau modèle');
            setLib((l) => [...l, t]);
            onOpenTemplate(t.id);
          }}
        >
          Nouveau modèle vierge
        </button>
        <button className="tbtn normal-case tracking-normal" onClick={imp.pick}>
          Importer un programme…
        </button>
        {imp.input}
      </div>
      <p className="text-xs text-c-muted">Les modèles de la bibliothèque sont copiés dans les projets : modifier la copie ne change pas l’original.</p>
      <TemplateList
        templates={data.library}
        onOpen={(t) => onOpenTemplate(t.id)}
        onRename={(id, name) => setLib((l) => l.map((t) => (t.id === id ? { ...t, name, updatedAt: Date.now() } : t)))}
        onDuplicate={(id) =>
          setLib((l) => {
            const src = l.find((t) => t.id === id);
            return src ? [...l, cloneTemplate(src, `${src.name} (copie)`)] : l;
          })
        }
        onDelete={(id) => setLib((l) => l.filter((t) => t.id !== id))}
        onExport={(t) => downloadProgram(t)}
        empty="La bibliothèque est vide."
      />
      {imp.dialog}
    </section>
  );
}
