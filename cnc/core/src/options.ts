// Machine options: global settings, then project overrides, then control screen overrides.
import type { MachineOptions, MachineSettings, Project } from './types';

export type OptionKey = keyof MachineOptions;
export type OptionLevel = 'global' | 'project' | 'control';

export const OPTION_KEYS: readonly OptionKey[] = ['pauseSpindle', 'keepZ'];

export const OPTION_LABELS: Record<OptionKey, { label: string; hint: string }> = {
  pauseSpindle: { label: 'Couper la broche en pause', hint: 'La pause d’un job arrête aussi la broche ; la reprise la relance avant de repartir.' },
  keepZ: { label: 'Garder le Z actuel pour aller en XY', hint: 'Aller au zéro, Aller à, coin du brut et trous de grille bougent en XY sans remonter Z tout en haut.' },
};

export const OPTION_LEVEL_LABEL: Record<OptionLevel, string> = { global: 'Réglages', project: 'Projet', control: 'Pilotage' };

export const defaultOptions = (): MachineOptions => ({ pauseSpindle: true, keepZ: true });

export interface ResolvedOptions {
  values: MachineOptions;
  /** Level each value comes from. */
  from: Record<OptionKey, OptionLevel>;
}

/** Each option from the most specific level that sets it: control, then project, then the global settings. */
export function resolveOptions(settings: Pick<MachineSettings, 'options'>, project?: Pick<Project, 'options'> | null, control?: Partial<MachineOptions>): ResolvedOptions {
  const values = { ...settings.options };
  const from = {} as Record<OptionKey, OptionLevel>;
  for (const k of OPTION_KEYS) {
    from[k] = 'global';
    if (project?.options?.[k] !== undefined) {
      values[k] = project.options[k]!;
      from[k] = 'project';
    }
    if (control?.[k] !== undefined) {
      values[k] = control[k]!;
      from[k] = 'control';
    }
  }
  return { values, from };
}

/** Override map with `key` set, or removed when `value` is undefined. */
export function withOption(o: Partial<MachineOptions> | undefined, key: OptionKey, value: boolean | undefined): Partial<MachineOptions> {
  const next = { ...o };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return next;
}
