import type { ActionEnv, CncData, KeyAction, KeyBinding, Template } from '@toolbox/cnc-core';
import type { useMachine, useRunAction } from '../../shared/machine';
import type { StepRun } from './StepRun';
import type { Entry, GridEntry, Pending, Picker } from './model';

/** Latest values the global key handler reads; mutated in place so listeners never go stale. */
export interface Live {
  m: ReturnType<typeof useMachine>;
  data: CncData;
  env: ActionEnv;
  exec: ReturnType<typeof useRunAction>;
  pending: Pending | null;
  entry: Entry | null;
  grid: GridEntry | null;
  picker: Picker | null;
  stepRun: StepRun | null;
  programPause: { message: string } | null;
}

/** What the per-overlay key handlers use of the keyboard component. */
export interface KeyCtx {
  live: { current: Live };
  say: (text: string) => void;
  setEntry: (e: Entry | null) => void;
  setGrid: (g: GridEntry | null) => void;
  setPicker: (p: Picker | null) => void;
  setStep: (r: StepRun | null) => void;
  setPending: (p: Pending | null) => void;
  run: (a: KeyAction) => void;
  openEntry: (binding: KeyBinding, template: Template, where: string, mode?: Entry['mode']) => void;
  leaveStep: () => void;
}
