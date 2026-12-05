// Lists opened at the press of a key (templates, programs, both) and the .nc file reference.
import { allTemplates, runTemplateAction, templateGroup } from './templates';
import type { CncData, Id, KeyAction } from './types';

/** Imported .nc file as the actions see it; the files live on the device, not in CncData. */
export interface ProgramRef {
  id: Id;
  name: string;
  lineCount: number;
  seconds: number;
  /** Danger-level issues found in the file. */
  dangers: number;
  noCode: boolean;
}

/** One entry of a list opened at the press of a key; picking it runs `action`. */
export interface Choice {
  id: string;
  label: string;
  sub: string;
  action: KeyAction;
}

export interface ChoiceList {
  title: string;
  /** Said instead of opening an empty list. */
  empty: string;
  items: Choice[];
}

export const formatSeconds = (seconds: number): string => {
  const m = Math.round(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
};

export const programSub = (p: ProgramRef): string =>
  [
    `${p.lineCount} lignes`,
    p.seconds ? `≈ ${formatSeconds(p.seconds)}` : null,
    p.dangers ? `⚠ ${p.dangers} alerte${p.dangers > 1 ? 's' : ''}` : null,
    p.noCode ? 'sans G-code' : null,
  ]
    .filter(Boolean)
    .join(' · ');

/** The file of a runProgram action: by id, or by name after a re-import. */
export const findProgram = (programs: ProgramRef[], a: { fileId: Id; name: string }): ProgramRef | undefined =>
  programs.find((p) => p.id === a.fileId) ?? programs.find((p) => p.name === a.name);

const templateItems = (data: CncData): Choice[] =>
  allTemplates(data).map((f) => ({ id: f.template.id, label: f.template.name, sub: templateGroup(f), action: runTemplateAction(f) }));

const programItems = (programs: ProgramRef[]): Choice[] =>
  programs.map((p) => ({ id: p.id, label: p.name, sub: programSub(p), action: { kind: 'runProgram', fileId: p.id, name: p.name } }));

export const templateChoices = (data: CncData): ChoiceList => ({
  title: 'Choisir un modèle',
  empty: 'Aucun modèle',
  items: templateItems(data),
});

export const programChoices = (programs: ProgramRef[]): ChoiceList => ({
  title: 'Choisir un programme',
  empty: 'Aucun programme importé',
  items: programItems(programs),
});

/** Every template then every program; the sub line says which it is. */
export const anyChoices = (data: CncData, programs: ProgramRef[]): ChoiceList => ({
  title: 'Choisir un modèle ou un programme',
  empty: 'Aucun modèle ni programme',
  items: [
    ...templateItems(data).map((c) => ({ ...c, id: `t:${c.id}`, sub: `Modèle · ${c.sub}` })),
    ...programItems(programs).map((c) => ({ ...c, id: `p:${c.id}`, sub: `Programme · ${c.sub}` })),
  ],
});
