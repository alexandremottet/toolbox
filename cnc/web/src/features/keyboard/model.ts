import type { KeyBinding, Template, TemplateParam } from '@toolbox/cnc-core';

export const CONFIRM_MS = 5000;
export const HUD_MS = 900;
/** Window for the second Escape that cancels what the machine is doing. */
export const ESCAPE_MS = 1500;
export const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock']);

export const editable = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
};

export const lineCount = (gcode: string) => (gcode === '' ? 0 : gcode.replace(/\n$/, '').split('\n').length);

export interface Pending {
  binding: KeyBinding;
  at: number;
}

/** Param entry opened by a runTemplate binding: one param at a time, then a summary. */
export interface Entry {
  binding: KeyBinding;
  template: Template;
  where: string;
  params: TemplateParam[];
  vals: Record<string, number>;
  idx: number;
  buf: string;
  stage: 'input' | 'summary';
  /** run = one job; step = block by block. */
  mode: 'run' | 'step';
  error?: string;
}

/** Arrow-key list (templates, projects); `pick` gets the chosen index. */
export interface Picker {
  title: string;
  items: { id: string; label: string; sub: string }[];
  idx: number;
  pick: (idx: number) => void;
}

/** Grid origin wizard: hole X, hole Y, then fixture (0 = none, k = fixtures[k-1]). */
export interface GridEntry {
  stage: 'x' | 'y' | 'fixture';
  i: number;
  j: number;
  fix: number;
  buf: string;
  error?: string;
}

export const inRange = (p: TemplateParam, n: number) => (p.min === undefined || n >= p.min) && (p.max === undefined || n <= p.max);
