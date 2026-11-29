export type Mode = 'light' | 'dark' | 'system';
export type Resolved = 'light' | 'dark';

export interface ThemeInfo {
  id: string;
  label: string;
  /** Two accent colors, used for swatches in pickers. */
  swatch: [string, string];
}

/** Must match the `[data-theme="…"]` blocks in themes.css. The first one is the default. */
export const THEMES: readonly ThemeInfo[] = [
  { id: 'aurora', label: 'Aurora', swatch: ['#8b5cf6', '#06b6d4'] },
  { id: 'ocean', label: 'Ocean', swatch: ['#2563eb', '#14b8a6'] },
  { id: 'ember', label: 'Ember', swatch: ['#f97316', '#e11d48'] },
  { id: 'forest', label: 'Forest', swatch: ['#16a34a', '#ca8a04'] },
  { id: 'graphite', label: 'Graphite', swatch: ['#52525b', '#a1a1aa'] },
];

export const DEFAULT_THEME = THEMES[0]!.id;
export const MODES: readonly Mode[] = ['system', 'light', 'dark'];

/** Fallback page background per resolved mode, used until the stylesheet defines --tb-bg (no white flash). */
export const BOOT_BACKGROUND: Record<Resolved, string> = { light: '#f1f5f9', dark: '#020617' };

export const STORAGE_KEY = 'toolbox-theme';
