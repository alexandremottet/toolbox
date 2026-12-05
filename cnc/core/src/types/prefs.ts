import type { Id, Vec2 } from './common';

/* ---------- machine settings ---------- */

export type GridReference = 'home' | 'mpos';
/** Corner of the bed where the machine homes, seen from the front (X+ right, Y+ back). */
export type HomeCorner = 'bl' | 'br' | 'tl' | 'tr';

/**
 * Holes of the bed grid. reference 'home': MPos = home + sign · (origin + (index − indexBase) · pitch).
 * reference 'mpos': MPos = origin + sign · (index − indexBase) · pitch.
 */
export interface GridSettings {
  /** 'home': origin is the distance from the homing position (machineHome), whatever G54 is; 'mpos': origin is raw MPos. */
  reference: GridReference;
  pitchX: number;
  pitchY: number;
  /** Hole (indexBase, indexBase): distance from home ('home') or MPos ('mpos'). */
  originX: number;
  originY: number;
  /** Direction holes are counted in machine space: +1 when home is on the min side (left / front). */
  signX: 1 | -1;
  signY: 1 | -1;
  /** Signs follow the homing direction read from the machine ($23) instead of the corner picked by hand. */
  cornerFromMachine: boolean;
  /** Raw MPos origin of data saved before the home reference; converted once the home is known. */
  legacyMposOrigin?: Vec2;
  indexBase: 0 | 1;
  thread: string;
}

/** `measured`: where a homing cycle ended; otherwise computed from the GRBL settings ($23, $27, $130, $131). */
export interface MachineHome extends Vec2 {
  /** Unknown until a homing cycle or `$132` is seen. */
  z?: number;
  measured: boolean;
}

/** Physical locating piece (équerre…) whose reference corner sits at hole + (dx, dy), machine axes. */
export interface Fixture {
  id: Id;
  number: number;
  name: string;
  dx: number;
  dy: number;
  /** Own work zero of a jig, from its reference corner (machine axes); none when the piece has no zero. */
  zero?: Vec2;
}

export interface ProbeSettings {
  plateThickness: number;
  maxTravel: number;
  feedFast: number;
  feedSlow: number;
  /** Lift after touch, above the plate. */
  retract: number;
}

export interface JogSettings {
  steps: number[];
  feedXY: number;
  feedZ: number;
  /** Held key / button jogs until released, instead of one step per press. */
  continuous: boolean;
}

/** Machine behaviour: set globally, overridden per project, then on the control screen. */
export interface MachineOptions {
  /** Pausing a job also stops the spindle (GRBL spindle stop override); resuming restarts it. */
  pauseSpindle: boolean;
  /** XY rapids (go to zero, go to, grid hole) keep the current Z instead of lifting to the machine top. */
  keepZ: boolean;
}

/** How machine coordinates are shown: GRBL's raw MPos, or counted from the home. */
export type MachineCoords = 'grbl' | 'home';

export interface MachineSettings {
  grid: GridSettings;
  /** MPos of the homing position, kept across sessions; grid 'home' reference. */
  machineHome?: MachineHome;
  /** Display only: no command or stored value depends on it. */
  machineCoords: MachineCoords;
  fixtures: Fixture[];
  probe: ProbeSettings;
  jog: JogSettings;
  /** Default safe Z (work coords) for rapids. */
  safeZ: number;
  baud: number;
  /** Keyboard / USB keypad shortcuts. */
  keymap: KeyBinding[];
  options: MachineOptions;
}

/* ---------- keyboard shortcuts ---------- */

export type Axis = 'x' | 'y' | 'z';

export type KeyAction =
  | { kind: 'jog'; axis: Axis; dir: 1 | -1 }
  /** Next / previous jog step of settings.jog.steps. */
  | { kind: 'step'; dir: 1 | -1 }
  /** Toggles jog between step and continuous. */
  | { kind: 'jogMode' }
  | { kind: 'home' }
  | { kind: 'unlock' }
  | { kind: 'probe' }
  /** Hold when running, resume when held. */
  | { kind: 'holdResume' }
  | { kind: 'stop' }
  /** 'ask': the axes are picked from a list at each press. */
  | { kind: 'zero'; axes: Axis[] | 'ask' }
  /** Cancels the jog in progress (never a running program). */
  | { kind: 'jogCancel' }
  /** The current position takes these work coordinates (G10 L20); an absent axis is untouched. */
  | { kind: 'setWork'; values: Partial<Record<Axis, number>> }
  /** Rapid to work zero on these axes, Z lifted first when X or Y moves. */
  | { kind: 'gotoZero'; axes: Axis[] | 'ask' }
  /** Rapid to fixed work coordinates; an absent axis does not move. */
  | { kind: 'goto'; to: Partial<Record<Axis, number>> }
  /** Grid hole i·j (with a fixture or not): set the XY work origin there, rapid to it, or both. */
  | { kind: 'gridHole'; i: number; j: number; fixtureId: Id | null; mode: GridHoleMode }
  /** Wizard: hole X, hole Y, fixture, then set G54 XY there and move to it. */
  | { kind: 'gridOrigin' }
  /** List every template, pick one with the arrows, then param entry and launch. */
  | { kind: 'pickTemplate' }
  /** Imported .nc file; `name` is kept to label the key and to find the file again. */
  | { kind: 'runProgram'; fileId: Id; name: string }
  /** List every imported .nc file, pick one with the arrows and launch it. */
  | { kind: 'pickProgram' }
  /** List every template then every imported .nc file; a template goes through param entry, a program through the confirmation. */
  | { kind: 'pickAny' }
  /** Pick a project then a template, and run it block by block, Enter between blocks. */
  | { kind: 'stepProject' }
  /** projectId null = global library template, or the pointings when scope is 'pointings'. */
  | { kind: 'runTemplate'; projectId: Id | null; templateId: Id; scope?: 'pointings' }
  /** Prépa job (pointing id, null = picked from a list): G54 XY on its reference hole + work zero offset, then rapid to X0 Y0. */
  | { kind: 'workZero'; templateId: Id | null };
export type KeyActionKind = KeyAction['kind'];
export type GridHoleMode = 'set' | 'goto' | 'both';

export interface KeyBinding {
  id: Id;
  /** KeyboardEvent.code: physical key, independent of AZERTY/QWERTY. */
  code: string;
  /** KeyboardEvent.key at assignment time, for display. */
  label: string;
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  meta: boolean;
  action: KeyAction;
  /** Two presses needed (big overlay on the first). Never for stop/holdResume. */
  confirm: boolean;
}

/** Per-install display preferences, synced with the data. */
export interface Prefs {
  /** Selection highlight colour (preview, G-code, selected block), CSS hex. */
  highlight: string;
  /** Custom colour per physical key (KeyboardEvent.code → #rrggbb); beats any swatch. */
  keyColors: Record<string, string>;
  /** Named colour swatches; changing one recolours every key using it. */
  palette: Swatch[];
  /** Swatch explicitly chosen for a key; otherwise the action's auto swatch. */
  keySwatch: Record<string, Id>;
  /** Printed keycap sticker size, mm. */
  sticker: { w: number; h: number };
  /** Default content of a bound key (screen and sticker). */
  keyDisplay: KeyDisplay;
  /** Per physical key overrides: custom text and/or display mode. */
  keyLabels: Record<string, { text?: string; display?: KeyDisplay }>;
}

export type KeyDisplay = 'text' | 'icon' | 'both';

export interface Swatch {
  id: Id;
  name: string;
  color: string;
}
