// Template lookup shared by the key actions and the lists.
import type { CncData, Id, KeyAction, Project, Template } from './types';

/** Found template; `pointing` set for the pointings. */
export interface FoundTemplate {
  template: Template;
  project: Project | null;
  pointing?: true;
}

export const POINTINGS_LABEL = 'Pointages';

/** Group label: project name, Pointages or Bibliothèque. */
export const templateGroup = (f: Pick<FoundTemplate, 'project' | 'pointing'>): string =>
  f.project ? f.project.name : f.pointing ? POINTINGS_LABEL : 'Bibliothèque';

/** Template of a project, of the library when `projectId` is null, or of the pointings with scope 'pointings'. */
export function findTemplate(data: CncData, projectId: Id | null, templateId: Id, scope?: 'pointings'): FoundTemplate | undefined {
  if (scope === 'pointings') {
    const template = data.pointings.find((t) => t.id === templateId);
    return template && projectId === null ? { template, project: null, pointing: true } : undefined;
  }
  if (projectId === null) {
    const template = data.library.find((t) => t.id === templateId);
    return template ? { template, project: null } : undefined;
  }
  const project = data.projects.find((p) => p.id === projectId);
  const template = project?.templates.find((t) => t.id === templateId);
  return project && template ? { template, project } : undefined;
}

/** Names of the .nc files the templates run. */
export function includedFiles(data: CncData): string[] {
  const names = allTemplates(data).flatMap((f) => f.template.graph.nodes.flatMap((n) => (n.type === 'ncFile' && n.data.file ? [n.data.file] : [])));
  return [...new Set(names)].sort();
}

/** Every template: projects, then the library, then the pointings. */
export function allTemplates(data: CncData): FoundTemplate[] {
  return [
    ...data.projects.flatMap((project) => project.templates.map((template) => ({ template, project }))),
    ...data.library.map((template) => ({ template, project: null })),
    ...data.pointings.map((template) => ({ template, project: null, pointing: true as const })),
  ];
}

/** runTemplate action for a found template. */
export function runTemplateAction(f: FoundTemplate): Extract<KeyAction, { kind: 'runTemplate' }> {
  return f.pointing
    ? { kind: 'runTemplate', projectId: null, templateId: f.template.id, scope: 'pointings' }
    : { kind: 'runTemplate', projectId: f.project?.id ?? null, templateId: f.template.id };
}
