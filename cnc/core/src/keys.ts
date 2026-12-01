// Keyboard / USB keypad shortcuts: defaults, matching, key colours, key capture.
import { autoSwatchId, keyActionSpec } from './actions';
import { newId } from './id';
import type { CncData, KeyAction, KeyBinding, Prefs, Swatch } from './types';

type Combo = Pick<KeyBinding, 'code' | 'label' | 'ctrl' | 'shift' | 'alt' | 'meta'>;

function bind(code: string, label: string, action: KeyAction, mods: Partial<Combo> = {}): KeyBinding {
  return {
    id: newId(),
    code,
    label,
    ctrl: false,
    shift: false,
    alt: false,
    meta: false,
    ...mods,
    action,
    confirm: keyActionSpec(action.kind).confirmDefault,
  };
}

export function defaultKeymap(): KeyBinding[] {
  return [
    bind('ArrowLeft', '←', { kind: 'jog', axis: 'x', dir: -1 }),
    bind('ArrowRight', '→', { kind: 'jog', axis: 'x', dir: 1 }),
    bind('ArrowUp', '↑', { kind: 'jog', axis: 'y', dir: 1 }),
    bind('ArrowDown', '↓', { kind: 'jog', axis: 'y', dir: -1 }),
    bind('PageUp', 'Page↑', { kind: 'jog', axis: 'z', dir: 1 }),
    bind('PageDown', 'Page↓', { kind: 'jog', axis: 'z', dir: -1 }),
    bind('NumpadAdd', '+', { kind: 'step', dir: 1 }),
    bind('NumpadSubtract', '-', { kind: 'step', dir: -1 }),
    bind('NumLock', 'Verr num', { kind: 'jogMode' }),
    bind('Home', 'Origine', { kind: 'home' }),
    bind('Space', 'Espace', { kind: 'holdResume' }),
    bind('Escape', 'Échap', { kind: 'stop' }),
    bind('KeyG', 'G', { kind: 'gridOrigin' }),
    bind('KeyT', 'T', { kind: 'pickTemplate' }),
    bind('KeyP', 'P', { kind: 'stepProject' }),
  ];
}

export interface KeyEventLike {
  code: string;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
}

const sameMods = (b: Pick<KeyBinding, 'ctrl' | 'shift' | 'alt' | 'meta'>, ev: KeyEventLike): boolean =>
  b.ctrl === ev.ctrlKey && b.shift === ev.shiftKey && b.alt === ev.altKey && b.meta === ev.metaKey;

export function matchBinding(keymap: KeyBinding[], ev: KeyEventLike): KeyBinding | undefined {
  return keymap.find((b) => b.code === ev.code && sameMods(b, ev));
}

export function comboLabel(b: Pick<KeyBinding, 'label' | 'ctrl' | 'shift' | 'alt' | 'meta'>): string {
  const parts: string[] = [];
  if (b.ctrl) parts.push('Ctrl');
  if (b.alt) parts.push('Alt');
  if (b.shift) parts.push('Maj');
  if (b.meta) parts.push('Cmd');
  parts.push(b.label);
  return parts.join('+');
}

/** Where a key's colour comes from, in priority order. */
export type KeyFillSource = { kind: 'custom' } | { kind: 'swatch'; swatch: Swatch; auto: boolean } | { kind: 'none' };

/** Colour of a physical key: custom › chosen swatch › action's auto swatch › undefined. */
export function keyFill(prefs: Prefs, code: string, action: KeyAction | undefined): { color: string | undefined; source: KeyFillSource } {
  const custom = prefs.keyColors[code];
  if (custom) return { color: custom, source: { kind: 'custom' } };
  const chosen = prefs.palette.find((p) => p.id === prefs.keySwatch[code]);
  if (chosen) return { color: chosen.color, source: { kind: 'swatch', swatch: chosen, auto: false } };
  const auto = action && prefs.palette.find((p) => p.id === autoSwatchId(action));
  if (auto) return { color: auto.color, source: { kind: 'swatch', swatch: auto, auto: true } };
  return { color: undefined, source: { kind: 'none' } };
}

type KeyRef = Pick<KeyBinding, 'code' | 'label'>;

/** Swaps two physical keys: their bindings (every modifier combo) and their colour, swatch and text. */
export function swapKeys(data: CncData, a: KeyRef, b: KeyRef): CncData {
  if (a.code === b.code) return data;
  const other = (code: string): KeyRef | undefined => (code === a.code ? b : code === b.code ? a : undefined);
  const swapRec = <T,>(rec: Record<string, T>): Record<string, T> => {
    const out = { ...rec };
    delete out[a.code];
    delete out[b.code];
    if (rec[a.code] !== undefined) out[b.code] = rec[a.code]!;
    if (rec[b.code] !== undefined) out[a.code] = rec[b.code]!;
    return out;
  };
  const keymap = data.settings.keymap.map((k) => {
    const to = other(k.code);
    return to ? { ...k, code: to.code, label: to.label } : k;
  });
  const { keyColors, keySwatch, keyLabels } = data.prefs;
  return { ...data, settings: { ...data.settings, keymap }, prefs: { ...data.prefs, keyColors: swapRec(keyColors), keySwatch: swapRec(keySwatch), keyLabels: swapRec(keyLabels) } };
}

const comboKey = (b: KeyBinding): string => `${b.code}|${+b.ctrl}${+b.shift}${+b.alt}${+b.meta}`;

export function keymapConflicts(keymap: KeyBinding[]): string[][] {
  const groups = new Map<string, string[]>();
  for (const b of keymap) {
    const k = comboKey(b);
    groups.set(k, [...(groups.get(k) ?? []), b.id]);
  }
  return [...groups.values()].filter((g) => g.length > 1);
}

const MODIFIER_CODES = new Set([
  'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight',
  'MetaLeft', 'MetaRight', 'OSLeft', 'OSRight', 'CapsLock', 'Fn', 'FnLock',
]);
const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'OS', 'CapsLock', 'Fn', 'FnLock', 'Hyper', 'Super']);

const KEY_NAMES: Record<string, string> = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  PageUp: 'Page↑',
  PageDown: 'Page↓',
  Home: 'Origine',
  End: 'Fin',
  ' ': 'Espace',
  Spacebar: 'Espace',
  Escape: 'Échap',
  Esc: 'Échap',
  Enter: 'Entrée',
  Tab: 'Tab',
  Backspace: 'Retour',
  Delete: 'Suppr',
  Insert: 'Inser',
  NumLock: 'Verr num',
  Clear: 'Clear',
};

export interface KeyEventWithKey extends KeyEventLike {
  key: string;
}

export function bindingFromEvent(ev: KeyEventWithKey): Pick<KeyBinding, 'code' | 'label' | 'ctrl' | 'shift' | 'alt' | 'meta'> | null {
  if (!ev.code || MODIFIER_CODES.has(ev.code) || MODIFIER_KEYS.has(ev.key)) return null;
  const named = KEY_NAMES[ev.key] ?? (ev.code === 'Space' ? 'Espace' : undefined);
  const label = named ?? ([...ev.key].length === 1 ? ev.key.toUpperCase() : ev.key || ev.code);
  return { code: ev.code, label, ctrl: ev.ctrlKey, shift: ev.shiftKey, alt: ev.altKey, meta: ev.metaKey };
}
