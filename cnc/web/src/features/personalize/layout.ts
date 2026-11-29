// Apple A1243 wired keyboard (French AZERTY, ISO, numpad) as data. Units: 1u = one standard key.
export interface KeyDef {
  /** KeyboardEvent.code; absent for keys the browser never reports (Eject, Fn). */
  code?: string;
  /** Printed legend. */
  legend: string;
  /** Label stored in a binding (defaults to the first legend token, upper-cased). */
  label?: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

type Item = { code?: string; legend: string; label?: string; w?: number; h?: number } | number;

const k = (code: string, legend: string, w = 1, extra: { label?: string; h?: number } = {}): Item => ({ code, legend, w, ...extra });
const inert = (legend: string, w = 1): Item => ({ legend, w });

const FN_H = 0.75;
const rowY = (r: number) => (r === 0 ? 0 : 1.1 + (r - 1));
const MAIN_W = 15;
const NAV_X = MAIN_W + 0.5;
const PAD_X = NAV_X + 3 + 0.5;

const BUILT: KeyDef[] = [];
function place(row: number, x0: number, items: Item[]) {
  let x = x0;
  for (const it of items) {
    if (typeof it === 'number') {
      x += it;
      continue;
    }
    const w = it.w ?? 1;
    BUILT.push({ ...it, x, y: rowY(row), w, h: it.h ?? (row === 0 ? FN_H : 1) });
    x += w;
  }
}

const fkeys = (from: number, to: number): Item[] => Array.from({ length: to - from + 1 }, (_, i) => k(`F${from + i}`, `F${from + i}`, 1, { label: `F${from + i}` }));

// Row 0: function row.
place(0, 0, [k('Escape', 'esc', 1, { label: 'Échap' }), 0.5, ...fkeys(1, 12), inert('⏏', 1.5)]);
place(0, NAV_X, fkeys(13, 15));
place(0, PAD_X, fkeys(16, 19));

// Row 1. macOS reports IntlBackslash and Backquote swapped on ISO Apple keyboards: the key left of 1 is IntlBackslash, the one next to left Shift is Backquote.
place(1, 0, [
  k('IntlBackslash', '@ #'),
  k('Digit1', '& 1'),
  k('Digit2', 'é 2'),
  k('Digit3', '" 3'),
  k('Digit4', "' 4"),
  k('Digit5', '( 5'),
  k('Digit6', '§ 6'),
  k('Digit7', 'è 7'),
  k('Digit8', '! 8'),
  k('Digit9', 'ç 9'),
  k('Digit0', 'à 0'),
  k('Minus', ') °'),
  k('Equal', '- _'),
  k('Backspace', '⌫', 2, { label: 'Retour' }),
]);
place(1, NAV_X, [inert('fn'), k('Home', 'home', 1, { label: 'Origine' }), k('PageUp', 'pg ↑', 1, { label: 'Page↑' })]);
place(1, PAD_X, [k('NumLock', '⌧', 1, { label: 'Verr num' }), k('NumpadEqual', '='), k('NumpadDivide', '/'), k('NumpadMultiply', '*')]);

// Rows 2-3: ISO Enter is drawn as one tall rectangle.
place(2, 0, [
  k('Tab', '⇥', 1.5, { label: 'Tab' }),
  k('KeyQ', 'A'),
  k('KeyW', 'Z'),
  k('KeyE', 'E'),
  k('KeyR', 'R'),
  k('KeyT', 'T'),
  k('KeyY', 'Y'),
  k('KeyU', 'U'),
  k('KeyI', 'I'),
  k('KeyO', 'O'),
  k('KeyP', 'P'),
  k('BracketLeft', '^ ¨'),
  k('BracketRight', '$ *', 1.25),
  k('Enter', '⏎', 1.25, { label: 'Entrée', h: 2 }),
]);
place(2, NAV_X, [k('Delete', '⌦', 1, { label: 'Suppr' }), k('End', 'end', 1, { label: 'Fin' }), k('PageDown', 'pg ↓', 1, { label: 'Page↓' })]);
place(2, PAD_X, [k('Numpad7', '7'), k('Numpad8', '8'), k('Numpad9', '9'), k('NumpadSubtract', '-')]);

place(3, 0, [
  k('CapsLock', '⇪', 1.75, { label: 'Verr maj' }),
  k('KeyA', 'Q'),
  k('KeyS', 'S'),
  k('KeyD', 'D'),
  k('KeyF', 'F'),
  k('KeyG', 'G'),
  k('KeyH', 'H'),
  k('KeyJ', 'J'),
  k('KeyK', 'K'),
  k('KeyL', 'L'),
  k('Semicolon', 'M'),
  k('Quote', 'ù %'),
  k('Backslash', '` £'),
]);
place(3, PAD_X, [k('Numpad4', '4'), k('Numpad5', '5'), k('Numpad6', '6'), k('NumpadAdd', '+')]);

place(4, 0, [
  k('ShiftLeft', '⇧', 1.25, { label: 'Maj' }),
  k('Backquote', '< >'),
  k('KeyZ', 'W'),
  k('KeyX', 'X'),
  k('KeyC', 'C'),
  k('KeyV', 'V'),
  k('KeyB', 'B'),
  k('KeyN', 'N'),
  k('KeyM', ', ?'),
  k('Comma', '; .'),
  k('Period', ': /'),
  k('Slash', '= +'),
  k('ShiftRight', '⇧', 2.75, { label: 'Maj' }),
]);
place(4, NAV_X, [1, k('ArrowUp', '↑', 1, { label: '↑' })]);
place(4, PAD_X, [k('Numpad1', '1'), k('Numpad2', '2'), k('Numpad3', '3'), k('NumpadEnter', '⏎', 1, { label: 'Entrée', h: 2 })]);

place(5, 0, [
  k('ControlLeft', 'ctrl', 1.25, { label: 'Ctrl' }),
  k('AltLeft', 'alt ⌥', 1.25, { label: 'Alt' }),
  k('MetaLeft', 'cmd ⌘', 1.25, { label: 'Cmd' }),
  k('Space', '', 7.5, { label: 'Espace' }),
  k('MetaRight', 'cmd ⌘', 1.25, { label: 'Cmd' }),
  k('AltRight', 'alt ⌥', 1.25, { label: 'Alt' }),
  k('ControlRight', 'ctrl', 1.25, { label: 'Ctrl' }),
]);
place(5, NAV_X, [k('ArrowLeft', '←', 1, { label: '←' }), k('ArrowDown', '↓', 1, { label: '↓' }), k('ArrowRight', '→', 1, { label: '→' })]);
place(5, PAD_X, [k('Numpad0', '0', 2), k('NumpadDecimal', ',')]);

export const KEYS: readonly KeyDef[] = BUILT;
export const KBD_W = PAD_X + 4;
export const KBD_H = rowY(5) + 1;
export const KEY_BY_CODE: ReadonlyMap<string, KeyDef> = new Map(KEYS.flatMap((d) => (d.code ? [[d.code, d] as const] : [])));

const UNBINDABLE = new Set(['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'CapsLock']);
/** Modifier-only keys cannot carry a binding (the capture flow ignores them too). */
export const isBindable = (d: KeyDef): boolean => !!d.code && !UNBINDABLE.has(d.code);

export const keyLabel = (d: KeyDef): string => d.label ?? (d.legend.split(' ')[0] ?? d.legend).toUpperCase();
export const keyTitle = (d: KeyDef): string => d.legend || 'Espace';
