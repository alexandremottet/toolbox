import { PROGRAM_FILE_EXT, newTemplate } from '@toolbox/cnc-core';
import { useRef } from 'react';
import type { PrepProject } from '../../shared/data';
import { cncProjectFile, compileNc, importProgramFile, programFile } from '../../shared/prep';
import { ConfirmButton, Section, downloadText, safeName, useToast } from '../../shared/ui';

interface Props {
  project: PrepProject;
  onChange: (fn: (p: PrepProject) => PrepProject) => void;
  onEdit: (templateId: string) => void;
}

export function ProgramsPanel({ project, onChange, onEdit }: Props) {
  const toast = useToast();
  const base = safeName(project.name);
  const setT = (id: string, name: string) => onChange((p) => ({ ...p, templates: p.templates.map((t) => (t.id === id ? { ...t, name } : t)) }));
  const hasPointing = !!project.pointing.templateId;
  const fileRef = useRef<HTMLInputElement>(null);
  const importFile = async (file: File) => {
    try {
      const text = await file.text();
      const { replaced } = importProgramFile(project, text);
      onChange((p) => importProgramFile(p, text).project);
      toast(replaced ? 'Programme remplacé' : 'Programme importé');
    } catch (e) {
      toast(`Erreur : ${String((e as Error)?.message ?? e)}`);
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <Section title="Programmes">
        <button
          className="tbtn self-start"
          onClick={() => {
            const t = newTemplate('Nouveau programme');
            onChange((p) => ({ ...p, templates: [...p.templates, t] }));
            onEdit(t.id);
          }}
        >
          Nouveau programme vierge
        </button>
        <button className="tbtn self-start" onClick={() => fileRef.current?.click()}>
          Importer un programme…
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          aria-label="Fichier programme"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void importFile(f);
          }}
        />
        {project.templates.length === 0 && <p className="text-c-muted">Aucun programme.</p>}
        <ul className="flex flex-col gap-2">
          {project.templates.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-1 border border-c-line p-2">
              <input className="tfield min-w-0 flex-1" aria-label={`Nom du programme ${t.name}`} value={t.name} onChange={(e) => setT(t.id, e.target.value)} />
              {t.id === project.pointing.templateId && <span className="text-xs text-c-muted">pointage</span>}
              <button className="tbtn" onClick={() => onEdit(t.id)} aria-label={`Éditer ${t.name}`}>
                Éditer
              </button>
              <button
                className="tbtn"
                aria-label={`.nc de ${t.name}`}
                onClick={() => {
                  const r = compileNc(t);
                  if (r.errors.length) toast(`Programme en erreur : ${r.errors[0]}`);
                  else downloadText(`${base}-${safeName(t.name)}.nc`, r.gcode);
                }}
              >
                .nc
              </button>
              <button
                className="tbtn"
                aria-label={`Exporter le programme ${t.name}`}
                onClick={() => downloadText(`${base}-${safeName(t.name)}${PROGRAM_FILE_EXT}`, programFile(project, t), 'application/json')}
              >
                Exporter le programme
              </button>
              <ConfirmButton
                danger
                className="tbtn-danger"
                question="Supprimer ?"
                onConfirm={() =>
                  onChange((p) => ({
                    ...p,
                    templates: p.templates.filter((x) => x.id !== t.id),
                    pointing: t.id === p.pointing.templateId ? { ...p.pointing, templateId: null, sourceKey: '' } : p.pointing,
                  }))
                }
              >
                ×
              </ConfirmButton>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Export vers CNC">
        <p className="text-xs text-c-muted">Crée un fichier projet à importer dans l’appli CNC (Projets, Importer un projet…).</p>
        {hasPointing && (
          <p className="text-xs text-c-muted">
            Avant le pointage, définir l’origine pièce X Y sur le trou {project.pointing.refI}·{project.pointing.refJ} (angle du patron).
          </p>
        )}
        <button className="tbtn-accent self-start" disabled={project.templates.length === 0} onClick={() => downloadText(`${base}.cncproj.json`, cncProjectFile(project), 'application/json')}>
          Exporter vers CNC
        </button>
      </Section>
    </div>
  );
}
