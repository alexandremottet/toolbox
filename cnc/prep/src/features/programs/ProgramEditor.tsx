import { TemplateEditor } from '@toolbox/cnc-editor';
import type { TemplateGraph, TemplateParam } from '@toolbox/cnc-core';
import { useMemo } from 'react';
import type { PrepProject } from '../../shared/data';
import { previewSettings } from '../../shared/prep';

interface Props {
  project: PrepProject;
  templateId: string;
  onChange: (fn: (p: PrepProject) => PrepProject) => void;
  onBack: () => void;
}

/** Wires the shared block editor to one template of the prep project. */
export function ProgramEditor({ project, templateId, onChange, onBack }: Props) {
  const settings = useMemo(previewSettings, []);
  const template = project.templates.find((t) => t.id === templateId);
  if (!template) {
    return (
      <div className="flex flex-col items-start gap-3 p-3">
        <p className="text-c-muted">Programme introuvable.</p>
        <button className="tbtn" onClick={onBack}>
          ← Retour
        </button>
      </div>
    );
  }
  const save = (graph: TemplateGraph, params: TemplateParam[]) =>
    onChange((p) => ({ ...p, templates: p.templates.map((t) => (t.id === templateId ? { ...t, graph, params, updatedAt: Date.now() } : t)) }));
  return <TemplateEditor template={template} settings={settings} onChange={save} onBack={onBack} />;
}
