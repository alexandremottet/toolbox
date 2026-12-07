import { TemplateEditor as Editor } from '@toolbox/cnc-editor';
import type { CncData, Template, TemplateGraph, TemplateParam } from '@toolbox/cnc-core';
import { useMemo } from 'react';
import { useData } from '../../shared/data';
import { useNc, useNcIncludes } from '../../shared/nc';

interface Props {
  scope: string;
  templateId: string;
  onBack: () => void;
}

/** Wires the shared block editor to the app store; scope is 'library', 'pointings' or a project id. */
export function TemplateEditor({ scope, templateId, onBack }: Props) {
  const { data, update } = useData();
  const { files } = useNc();
  const includes = useNcIncludes();
  const fileNames = useMemo(() => files.filter((f) => !f.noCode).map((f) => f.name), [files]);
  const list = scope === 'library' ? data.library : scope === 'pointings' ? data.pointings : (data.projects.find((p) => p.id === scope)?.templates ?? []);
  const template = list.find((t) => t.id === templateId);
  if (!template) {
    return (
      <div className="flex flex-col items-start gap-3 p-3">
        <p className="text-c-muted">Modèle introuvable.</p>
        <button className="tbtn" onClick={onBack}>
          ← Retour
        </button>
      </div>
    );
  }
  const save = (graph: TemplateGraph, params: TemplateParam[]) => {
    const apply = (l: Template[]) => l.map((x) => (x.id === templateId ? { ...x, graph, params, updatedAt: Date.now() } : x));
    update((d: CncData) =>
      scope === 'library'
        ? { ...d, library: apply(d.library) }
        : scope === 'pointings'
          ? { ...d, pointings: apply(d.pointings) }
          : { ...d, projects: d.projects.map((p) => (p.id === scope ? { ...p, templates: apply(p.templates), updatedAt: Date.now() } : p)) },
    );
  };
  return <Editor template={template} settings={data.settings} onChange={save} onBack={onBack} files={includes} fileNames={fileNames} />;
}
