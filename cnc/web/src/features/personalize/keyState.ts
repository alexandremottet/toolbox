// Per-physical-key view of the keymap: primary binding, extras, conflicts, colours.
import { comboLabel, describeAction, keyFill, keymapConflicts, shortActionLabel, type CncData, type KeyAction, type KeyBinding, type KeyDisplay, type KeyFillSource, type Swatch } from '@toolbox/cnc-core';

export const NEUTRAL_BOUND = '#9db4c8';
export const DEFAULT_EMPTY = '#e5e7eb';

export interface KeyInfo {
  primary: KeyBinding;
  others: KeyBinding[];
  conflict: boolean;
}

const plain = (b: KeyBinding) => !(b.ctrl || b.shift || b.alt || b.meta);

/** Bindings grouped by physical key; the unmodified binding wins as primary. */
export function keyInfos(keymap: KeyBinding[]): Map<string, KeyInfo> {
  const bad = new Set(keymapConflicts(keymap).flat());
  const groups = new Map<string, KeyBinding[]>();
  for (const b of keymap) groups.set(b.code, [...(groups.get(b.code) ?? []), b]);
  const out = new Map<string, KeyInfo>();
  for (const [code, list] of groups) {
    const primary = list.find(plain) ?? list[0]!;
    out.set(code, { primary, others: list.filter((b) => b !== primary), conflict: list.some((b) => bad.has(b.id)) });
  }
  return out;
}

/** Fill of a physical key: core's keyFill, neutral when no colour resolves. */
export function resolveFill(data: CncData, code: string, action: KeyAction | undefined): { color: string; source: KeyFillSource } {
  const f = keyFill(data.prefs, code, action);
  return { color: f.color ?? (action ? NEUTRAL_BOUND : DEFAULT_EMPTY), source: f.source };
}

/** Bound physical keys grouped by the swatch they take (explicit or auto), in palette order. */
export function swatchUsage(data: CncData): { swatch: Swatch; codes: string[] }[] {
  const by = new Map<string, string[]>();
  for (const [code, info] of keyInfos(data.settings.keymap)) {
    const { source } = keyFill(data.prefs, code, info.primary.action);
    if (source.kind === 'swatch') by.set(source.swatch.id, [...(by.get(source.swatch.id) ?? []), code]);
  }
  return data.prefs.palette.map((swatch) => ({ swatch, codes: by.get(swatch.id) ?? [] }));
}

export { contrastText } from '../../shared/ui/color';

export const bindingLines = (list: KeyBinding[], data: CncData): string[] => list.map((b) => `${comboLabel(b)} → ${describeAction(b.action, data)}`);
export const shortLabel = (b: KeyBinding, data: CncData): string => shortActionLabel(b.action, data);

export interface KeyFace {
  text: string;
  action: KeyAction;
  display: KeyDisplay;
}

/** What a bound key shows (screen and sticker): custom text or default label, per-key or global display mode. */
export function keyFace(code: string, data: CncData, info: KeyInfo): KeyFace {
  const o = data.prefs.keyLabels[code];
  return { text: o?.text || shortLabel(info.primary, data), action: info.primary.action, display: o?.display ?? data.prefs.keyDisplay };
}
