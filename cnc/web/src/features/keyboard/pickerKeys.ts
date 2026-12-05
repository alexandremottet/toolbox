import type { CncData, KeyBinding, Project } from '@toolbox/cnc-core';
import type { KeyCtx } from './ctx';
import type { Picker } from './model';

/** Key handler of the arrow-key list. */
export function pickerKeyHandler({ setPicker }: KeyCtx) {
  return (e: KeyboardEvent, p: Picker) => {
    if (e.key === 'Escape') return setPicker(null);
    const n = p.items.length;
    if (e.key === 'ArrowDown') return setPicker({ ...p, idx: (p.idx + 1) % n });
    if (e.key === 'ArrowUp') return setPicker({ ...p, idx: (p.idx - 1 + n) % n });
    if (e.key === 'Enter' && !e.repeat) {
      setPicker(null);
      p.pick(p.idx);
    }
  };
}

/** Opens the project then template lists of the step-by-step run. */
export function pickProject({ say, setPicker, openEntry }: KeyCtx, b: KeyBinding, data: CncData) {
  if (!data.projects.length) return say('Aucun projet');
  const chooseTemplate = (project: Project) => {
    if (!project.templates.length) return say('Projet sans modèle');
    if (project.templates.length === 1) return openEntry(b, project.templates[0]!, project.name, 'step');
    setPicker({
      title: `Modèle de « ${project.name} »`,
      items: project.templates.map((t) => ({ id: t.id, label: t.name, sub: `${t.graph.nodes.length} blocs` })),
      idx: 0,
      pick: (k) => openEntry(b, project.templates[k]!, project.name, 'step'),
    });
  };
  setPicker({
    title: 'Projet pas à pas',
    items: data.projects.map((p) => ({
      id: p.id,
      label: p.name,
      sub: `${p.templates.length} modèle${p.templates.length > 1 ? 's' : ''}`,
    })),
    idx: 0,
    pick: (k) => chooseTemplate(data.projects[k]!),
  });
}
