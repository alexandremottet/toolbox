// Machine actions: one registry shared by the machine panel buttons and the keyboard shortcuts.
import { compile } from './compile';
import { formatNumber } from './format';
import { homeCommands, jogCommand, probeZCommands } from './grbl';
import { gotoMachineXYCommands, gotoWorkCommands, type MoveOptions, gotoWorkZeroCommands, jobWorkZeroCommands, setHereCommands, setWorkOriginXYCommands, workOriginFromGrid, zeroHereCommands } from './grid';
import type { Axis, CncData, GridHoleMode, Id, KeyAction, KeyActionKind, MachineOptions, MachineSettings, Project, Template } from './types';

export type ActionOf<K extends KeyActionKind> = Extract<KeyAction, { kind: K }>;

type Raw = Record<string, unknown>;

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

/** What actions may read beyond the action itself. */
export interface ActionEnv {
  data: CncData;
  programs: ProgramRef[];
  /** Resolved machine options; the global settings when absent. */
  options?: MachineOptions;
}

const moveOpts = (env: ActionEnv): MoveOptions => ({ keepZ: (env.options ?? env.data.settings.options).keepZ });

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

export interface ActionDef<K extends KeyActionKind> {
  label: string;
  confirmDefault: boolean;
  confirmAllowed: boolean;
  /** machine: link up and machine connected; link: link up only; none: always. */
  needs: 'machine' | 'link' | 'none';
  /** Opens a keyboard wizard instead of acting at once. */
  wizard: boolean;
  /** Example with every field set, for the icon gallery and a new binding. */
  sample: ActionOf<K>;
  swatch(a: ActionOf<K>): string;
  describe(a: ActionOf<K>, data: CncData, step?: number): string;
  short(a: ActionOf<K>, data: CncData): string;
  details(a: ActionOf<K>, env: ActionEnv, step: number): string;
  parse(raw: Raw): ActionOf<K> | undefined;
  /** List to pick from at each press, or null when the action runs as is. */
  choices?(a: ActionOf<K>, env: ActionEnv): ChoiceList | null;
}

/* ---------- template lookup ---------- */

/** Found template; `pointing` set for the pointings. */
export interface FoundTemplate {
  template: Template;
  project: Project | null;
  pointing?: true;
}

export const POINTINGS_LABEL = 'Pointages';

/** Group label: project name, Pointages or Bibliothèque. */
export const templateGroup = (f: Pick<FoundTemplate, 'project' | 'pointing'>): string => (f.project ? f.project.name : f.pointing ? POINTINGS_LABEL : 'Bibliothèque');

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

/** Every template: projects, then the library, then the pointings. */
export function allTemplates(data: CncData): FoundTemplate[] {
  return [
    ...data.projects.flatMap((project) => project.templates.map((template) => ({ template, project }))),
    ...data.library.map((template) => ({ template, project: null })),
    ...data.pointings.map((template) => ({ template, project: null, pointing: true as const })),
  ];
}

/** runTemplate action for a found template. */
export function runTemplateAction(f: FoundTemplate): ActionOf<'runTemplate'> {
  return f.pointing ? { kind: 'runTemplate', projectId: null, templateId: f.template.id, scope: 'pointings' } : { kind: 'runTemplate', projectId: f.project?.id ?? null, templateId: f.template.id };
}

/* ---------- helpers ---------- */

export const AXES: readonly Axis[] = ['x', 'y', 'z'];
const isAxis = (v: unknown): v is Axis => (AXES as readonly unknown[]).includes(v);
const isDir = (v: unknown): v is 1 | -1 => v === 1 || v === -1;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const up = (a: Axis): string => a.toUpperCase();
const axesOf = (raw: unknown): Axis[] => AXES.filter((a) => Array.isArray(raw) && raw.includes(a));
const axesOrAsk = (raw: unknown): Axis[] | 'ask' | undefined => {
  if (raw === 'ask') return 'ask';
  const axes = axesOf(raw);
  return axes.length ? axes : undefined;
};
const axesLabel = (axes: Axis[] | 'ask', sep = ' '): string => (axes === 'ask' ? '(au choix)' : axes.map(up).join(sep));

/** Every non-empty set of axes, singles first. */
export const AXIS_SETS: Axis[][] = [['x'], ['y'], ['z'], ['x', 'y'], ['x', 'z'], ['y', 'z'], ['x', 'y', 'z']];

const axisChoices = <K extends 'zero' | 'gotoZero'>(kind: K, title: string, env: ActionEnv): ChoiceList => ({
  title,
  empty: '',
  items: AXIS_SETS.map((axes) => {
    const action = { kind, axes } as ActionOf<K>;
    return { id: axes.join(''), label: axes.map(up).join(''), sub: def(kind).details(action, env, 0), action };
  }),
});

export const formatSeconds = (seconds: number): string => {
  const m = Math.round(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
};

const programSub = (p: ProgramRef): string =>
  [`${p.lineCount} lignes`, p.seconds ? `≈ ${formatSeconds(p.seconds)}` : null, p.dangers ? `⚠ ${p.dangers} alerte${p.dangers > 1 ? 's' : ''}` : null, p.noCode ? 'sans G-code' : null].filter(Boolean).join(' · ');

/** The file of a runProgram action: by id, or by name after a re-import. */
export const findProgram = (programs: ProgramRef[], a: Pick<ActionOf<'runProgram'>, 'fileId' | 'name'>): ProgramRef | undefined =>
  programs.find((p) => p.id === a.fileId) ?? programs.find((p) => p.name === a.name);
const coordsOf = (raw: unknown): Partial<Record<Axis, number>> => (isObj(raw) ? Object.fromEntries(AXES.filter((a) => finite(raw[a])).map((a) => [a, raw[a]])) : {});
const hasCoords = (c: Partial<Record<Axis, number>>): boolean => AXES.some((a) => c[a] !== undefined);
/** "X10 Y-2.5", with `sep` between axes. */
export const coordsLabel = (c: Partial<Record<Axis, number>>, sep = ' '): string =>
  AXES.filter((a) => c[a] !== undefined)
    .map((a) => `${up(a)}${formatNumber(c[a]!)}`)
    .join(sep);
const clip = (s: string, n = 10): string => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const lineCount = (gcode: string) => (gcode === '' ? 0 : gcode.replace(/\n$/, '').split('\n').length);
const GRID_MODES: readonly GridHoleMode[] = ['set', 'goto', 'both'];

export const GRID_HOLE_MODE_LABEL: Record<GridHoleMode, string> = {
  set: 'définir l’origine XY',
  goto: 'aller au trou',
  both: 'origine XY et déplacement',
};

/** G-code of a grid hole action. */
export function gridHoleCommands(settings: MachineSettings, a: Pick<ActionOf<'gridHole'>, 'i' | 'j' | 'fixtureId' | 'mode'>, opts: MoveOptions = {}): string[] {
  const pos = workOriginFromGrid(settings, { i: a.i, j: a.j, fixtureId: a.fixtureId });
  return [...(a.mode === 'goto' ? [] : setWorkOriginXYCommands(pos)), ...(a.mode === 'set' ? [] : gotoMachineXYCommands(pos, opts))];
}

const base = { confirmDefault: false, confirmAllowed: true, needs: 'machine', wizard: false, swatch: () => 'machine' } as const;

/* ---------- registry ---------- */

/** Every machine action; the key order is the order of the pickers. */
export const ACTIONS: { [K in KeyActionKind]: ActionDef<K> } = {
  jog: {
    ...base,
    label: 'Jog',
    sample: { kind: 'jog', axis: 'x', dir: 1 },
    swatch: (a) => (a.axis === 'z' ? 'z' : 'xy'),
    describe: (a, _d, step) => {
      const b = `${up(a.axis)}${a.dir > 0 ? '+' : '−'}`;
      return step === undefined ? b : `${b} ${formatNumber(step)} mm`;
    },
    short: (a) => `${up(a.axis)}${a.dir > 0 ? '+' : '−'}`,
    details: (a, { data: d }, step) => jogCommand({ [a.axis]: a.dir * step }, a.axis === 'z' ? d.settings.jog.feedZ : d.settings.jog.feedXY),
    parse: (r) => (isAxis(r.axis) && isDir(r.dir) ? { kind: 'jog', axis: r.axis, dir: r.dir } : undefined),
  },
  step: {
    ...base,
    label: 'Pas de jog',
    needs: 'none',
    sample: { kind: 'step', dir: 1 },
    swatch: () => 'step',
    describe: (a) => (a.dir > 0 ? 'Pas de jog suivant' : 'Pas de jog précédent'),
    short: (a) => (a.dir > 0 ? 'Pas+' : 'Pas−'),
    details: () => 'Change le pas de jog',
    parse: (r) => (isDir(r.dir) ? { kind: 'step', dir: r.dir } : undefined),
  },
  jogMode: {
    ...base,
    label: 'Jog pas / continu',
    confirmAllowed: false,
    needs: 'none',
    sample: { kind: 'jogMode' },
    swatch: () => 'step',
    describe: () => 'Jog pas / continu',
    short: () => 'Pas/Cont',
    details: (_a, { data: d }) => (d.settings.jog.continuous ? 'Passe en jog pas à pas' : 'Passe en jog continu (tant que la touche est appuyée)'),
    parse: () => ({ kind: 'jogMode' }),
  },
  jogCancel: {
    ...base,
    label: 'Annuler le jog',
    confirmAllowed: false,
    needs: 'link',
    sample: { kind: 'jogCancel' },
    swatch: () => 'safety',
    describe: () => 'Annuler le jog',
    short: () => 'Stop jog',
    details: () => 'Arrête le jog en cours',
    parse: () => ({ kind: 'jogCancel' }),
  },
  home: {
    ...base,
    label: 'Origine machine ($H)',
    confirmDefault: true,
    sample: { kind: 'home' },
    describe: () => 'Origine machine ($H)',
    short: () => '$H',
    details: () => homeCommands().join(' ; '),
    parse: () => ({ kind: 'home' }),
  },
  unlock: {
    ...base,
    label: 'Déverrouiller ($X)',
    confirmDefault: true,
    sample: { kind: 'unlock' },
    describe: () => 'Déverrouiller ($X)',
    short: () => '$X',
    details: () => 'reset si alarme ; $X',
    parse: () => ({ kind: 'unlock' }),
  },
  probe: {
    ...base,
    label: 'Palpage Z',
    confirmDefault: true,
    sample: { kind: 'probe' },
    describe: () => 'Palpage Z',
    short: () => 'Palp.Z',
    details: (_a, { data: d }) => probeZCommands(d.settings.probe).join(' ; '),
    parse: () => ({ kind: 'probe' }),
  },
  holdResume: {
    ...base,
    label: 'Pause / reprise',
    confirmAllowed: false,
    needs: 'link',
    sample: { kind: 'holdResume' },
    swatch: () => 'safety',
    describe: () => 'Pause / reprise',
    short: () => 'Pause',
    details: () => 'Pause si le programme tourne, reprise sinon',
    parse: () => ({ kind: 'holdResume' }),
  },
  stop: {
    ...base,
    label: 'Arrêt',
    confirmAllowed: false,
    needs: 'link',
    sample: { kind: 'stop' },
    swatch: () => 'safety',
    describe: () => 'Arrêt',
    short: () => 'STOP',
    details: () => 'Arrête le programme, ou annule le jog en cours',
    parse: () => ({ kind: 'stop' }),
  },
  zero: {
    ...base,
    label: 'Zéro pièce',
    confirmDefault: true,
    sample: { kind: 'zero', axes: ['x', 'y'] },
    describe: (a) => `Zéro pièce ${axesLabel(a.axes)}`,
    short: (a) => (a.axes === 'ask' ? '0 ?' : `0 ${axesLabel(a.axes, '')}`),
    details: (a) => (a.axes === 'ask' ? 'Axes choisis dans une liste à l’appui' : zeroHereCommands(a.axes).join(' ; ')),
    parse: (r) => {
      const axes = axesOrAsk(r.axes);
      return axes ? { kind: 'zero', axes } : undefined;
    },
    choices: (a, env) => (a.axes === 'ask' ? axisChoices('zero', 'Zéro pièce', env) : null),
  },
  setWork: {
    ...base,
    label: 'Définir la coordonnée pièce',
    confirmDefault: true,
    sample: { kind: 'setWork', values: { z: 0 } },
    describe: (a) => `Coordonnée pièce ${coordsLabel(a.values)}`,
    short: (a) => clip(`=${coordsLabel(a.values, '')}`),
    details: (a) => setHereCommands(a.values).join(' ; '),
    parse: (r) => {
      const values = coordsOf(r.values);
      return hasCoords(values) ? { kind: 'setWork', values } : undefined;
    },
  },
  gotoZero: {
    ...base,
    label: 'Aller au zéro pièce',
    confirmDefault: true,
    sample: { kind: 'gotoZero', axes: ['x', 'y'] },
    describe: (a) => `Aller au zéro pièce ${axesLabel(a.axes)}`,
    short: (a) => (a.axes === 'ask' ? '→0 ?' : `→0 ${axesLabel(a.axes, '')}`),
    details: (a, env) => (a.axes === 'ask' ? 'Axes choisis dans une liste à l’appui' : gotoWorkZeroCommands(a.axes, moveOpts(env)).join(' ; ')),
    parse: (r) => {
      const axes = axesOrAsk(r.axes);
      return axes ? { kind: 'gotoZero', axes } : undefined;
    },
    choices: (a, env) => (a.axes === 'ask' ? axisChoices('gotoZero', 'Aller au zéro pièce', env) : null),
  },
  goto: {
    ...base,
    label: 'Aller à (pièce)',
    confirmDefault: true,
    sample: { kind: 'goto', to: { x: 0, y: 0 } },
    describe: (a) => `Aller à ${coordsLabel(a.to)} (pièce)`,
    short: (a) => clip(`→${coordsLabel(a.to, '')}`),
    details: (a, env) => gotoWorkCommands(a.to, moveOpts(env)).join(' ; '),
    parse: (r) => {
      const to = coordsOf(r.to);
      return hasCoords(to) ? { kind: 'goto', to } : undefined;
    },
  },
  gridHole: {
    ...base,
    label: 'Trou de la grille',
    confirmDefault: true,
    sample: { kind: 'gridHole', i: 1, j: 1, fixtureId: null, mode: 'both' },
    describe: (a, d) => {
      const fixture = d.settings.fixtures.find((f) => f.id === a.fixtureId);
      return `Trou ${a.i}·${a.j}${fixture ? ` (${fixture.name})` : ''} — ${GRID_HOLE_MODE_LABEL[a.mode]}`;
    },
    short: (a) => `${a.mode === 'goto' ? '→' : '0'} ${a.i}·${a.j}`,
    details: (a, env) => gridHoleCommands(env.data.settings, a, moveOpts(env)).join(' ; '),
    parse: (r) => {
      const fixtureId = typeof r.fixtureId === 'string' && r.fixtureId !== '' ? r.fixtureId : null;
      const mode = GRID_MODES.find((m) => m === r.mode) ?? 'both';
      return Number.isInteger(r.i) && Number.isInteger(r.j) ? { kind: 'gridHole', i: r.i as number, j: r.j as number, fixtureId, mode } : undefined;
    },
  },
  runTemplate: {
    ...base,
    label: 'Lancer un modèle',
    confirmDefault: true,
    sample: { kind: 'runTemplate', projectId: null, templateId: '' },
    swatch: () => 'templates',
    describe: (a, d) => {
      const found = findTemplate(d, a.projectId, a.templateId, a.scope);
      return found ? `Lancer « ${found.template.name} » — ${templateGroup(found)}` : 'Modèle introuvable';
    },
    short: (a, d) => clip(findTemplate(d, a.projectId, a.templateId, a.scope)?.template.name ?? '?'),
    details: (a, { data: d }) => {
      const t = findTemplate(d, a.projectId, a.templateId, a.scope);
      if (!t) return 'Modèle introuvable';
      const r = compile(t.template.graph, d.settings, { params: t.template.params });
      return `Modèle « ${t.template.name} » · ${t.project ? `projet « ${t.project.name} »` : templateGroup(t)} · ${lineCount(r.gcode)} lignes de G-code${r.errors.length ? ` · ${r.errors.length} erreur(s)` : ''}`;
    },
    parse: (r) => {
      const projectId = r.projectId === null ? null : typeof r.projectId === 'string' && r.projectId !== '' ? r.projectId : undefined;
      const templateId = typeof r.templateId === 'string' && r.templateId !== '' ? r.templateId : undefined;
      if (projectId === undefined || !templateId) return undefined;
      if (r.scope === 'pointings') return projectId === null ? { kind: 'runTemplate', projectId, templateId, scope: 'pointings' } : undefined;
      return { kind: 'runTemplate', projectId, templateId };
    },
  },
  pickTemplate: {
    ...base,
    label: 'Choisir un modèle',
    confirmAllowed: false,
    sample: { kind: 'pickTemplate' },
    swatch: () => 'templates',
    describe: () => 'Choisir un modèle',
    short: () => 'Modèles',
    details: () => 'Liste des modèles, ↑/↓ puis Entrée',
    parse: () => ({ kind: 'pickTemplate' }),
    choices: (_a, { data }) => ({
      title: 'Choisir un modèle',
      empty: 'Aucun modèle',
      items: allTemplates(data).map((f) => ({ id: f.template.id, label: f.template.name, sub: templateGroup(f), action: runTemplateAction(f) })),
    }),
  },
  runProgram: {
    ...base,
    label: 'Lancer un programme',
    confirmDefault: true,
    sample: { kind: 'runProgram', fileId: '', name: '' },
    swatch: () => 'templates',
    describe: (a) => `Lancer le programme « ${a.name} »`,
    short: (a) => clip(a.name.replace(/\.(nc|ngc|gcode|tap|txt)$/i, '') || '?'),
    details: (a, { programs }) => {
      const p = findProgram(programs, a);
      return p ? `Programme « ${p.name} » · ${programSub(p)}` : 'Programme introuvable sur cet appareil';
    },
    parse: (r) =>
      typeof r.fileId === 'string' && r.fileId !== '' && typeof r.name === 'string' ? { kind: 'runProgram', fileId: r.fileId, name: r.name } : undefined,
  },
  pickProgram: {
    ...base,
    label: 'Choisir un programme',
    confirmAllowed: false,
    sample: { kind: 'pickProgram' },
    swatch: () => 'templates',
    describe: () => 'Choisir un programme',
    short: () => 'Progr.',
    details: () => 'Liste des programmes importés, ↑/↓ puis Entrée',
    parse: () => ({ kind: 'pickProgram' }),
    choices: (_a, { programs }) => ({
      title: 'Choisir un programme',
      empty: 'Aucun programme importé',
      items: programs.map((p) => ({ id: p.id, label: p.name, sub: programSub(p), action: { kind: 'runProgram', fileId: p.id, name: p.name } })),
    }),
  },
  stepProject: {
    ...base,
    label: 'Projet pas à pas',
    confirmAllowed: false,
    wizard: true,
    sample: { kind: 'stepProject' },
    swatch: () => 'templates',
    describe: () => 'Projet pas à pas',
    short: () => 'Pas à pas',
    details: () => 'Liste des projets, puis exécution bloc par bloc',
    parse: () => ({ kind: 'stepProject' }),
  },
  workZero: {
    ...base,
    label: 'Aller au 0 0 du travail',
    confirmDefault: true,
    sample: { kind: 'workZero', templateId: null },
    describe: (a, d) => {
      if (a.templateId === null) return 'Aller au 0 0 du travail (au choix)';
      const t = d.pointings.find((p) => p.id === a.templateId);
      return t ? `Aller au 0 0 du travail — ${t.name}` : 'Travail introuvable';
    },
    short: (a, d) => (a.templateId === null ? '0 0 trav.' : `0 0 ${clip(d.pointings.find((p) => p.id === a.templateId)?.name ?? '?', 7)}`),
    details: (a, env) => {
      if (a.templateId === null) return 'Liste des travaux Prépa, ↑/↓ puis Entrée';
      const meta = env.data.pointingMeta[a.templateId];
      return meta ? jobWorkZeroCommands(env.data.settings, meta, moveOpts(env)).join(' ; ') : 'Pas d’origine connue pour ce travail (réimporter depuis Prépa CNC)';
    },
    parse: (r) =>
      r.templateId === null || r.templateId === undefined ? { kind: 'workZero', templateId: null } : typeof r.templateId === 'string' && r.templateId !== '' ? { kind: 'workZero', templateId: r.templateId } : undefined,
    choices: (a, { data }) => {
      if (a.templateId !== null) return null;
      const items = data.pointings.filter((t) => data.pointingMeta[t.id]).map((t) => ({ id: t.id, label: t.name, sub: POINTINGS_LABEL, action: { kind: 'workZero' as const, templateId: t.id } }));
      return { title: 'Aller au 0 0 du travail', empty: 'Aucun travail Prépa importé', items };
    },
  },
  gridOrigin: {
    ...base,
    label: 'Origine depuis la grille',
    confirmAllowed: false,
    wizard: true,
    sample: { kind: 'gridOrigin' },
    describe: () => 'Origine depuis la grille',
    short: () => '0 grille',
    details: () => 'Trou X, trou Y, équerre, puis origine XY et déplacement au zéro',
    parse: () => ({ kind: 'gridOrigin' }),
  },
};

export const ACTION_KINDS = Object.keys(ACTIONS) as KeyActionKind[];

// The mapped type cannot relate a.kind to its entry, so calls go through the widened definition.
const def = (kind: KeyActionKind) => ACTIONS[kind] as unknown as ActionDef<KeyActionKind>;

export type KeyActionSpec = { kind: KeyActionKind } & ActionDef<KeyActionKind>;

export const KEY_ACTIONS: KeyActionSpec[] = ACTION_KINDS.map((kind) => ({ ...def(kind), kind }));

export const keyActionSpec = (kind: KeyActionKind): KeyActionSpec => ({ ...def(kind), kind });

export const describeAction = (a: KeyAction, data: CncData, step?: number): string => def(a.kind).describe(a, data, step);

/** Very short text for a keycap sticker or the on-screen keyboard. */
export const shortActionLabel = (a: KeyAction, data: CncData): string => def(a.kind).short(a, data);

/** Details shown in the confirmation overlay. */
export const actionDetails = (a: KeyAction, env: ActionEnv, step: number): string => def(a.kind).details(a, env, step);

/** List to pick from when the key is pressed, or null when the action runs as is. */
export const actionChoices = (a: KeyAction, env: ActionEnv): ChoiceList | null => def(a.kind).choices?.(a, env) ?? null;

/** Built-in swatch id an action takes when its key has no explicit swatch. */
export const autoSwatchId = (a: KeyAction): string => def(a.kind).swatch(a);

/** Stored action, or undefined when unknown or invalid. */
export function normalizeAction(raw: unknown): KeyAction | undefined {
  if (!isObj(raw) || typeof raw.kind !== 'string' || !Object.hasOwn(ACTIONS, raw.kind)) return undefined;
  return def(raw.kind as KeyActionKind).parse(raw);
}
