/** Everything is in millimetres, in A4 portrait page coordinates (210 × 297, origin top-left, y down). */

export type LineStyle = 'part' | 'gusset' | 'limit' | 'profile' | 'fold' | 'joint' | 'thin';
export type TextTone = 'normal' | 'muted' | 'limit' | 'bold';

export type Shape =
  | { kind: 'path'; d: string; style: LineStyle }
  | { kind: 'rect'; x: number; y: number; w: number; h: number; style: LineStyle }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; style: LineStyle }
  | { kind: 'hole'; x: number; y: number; d: number }
  /**
   * Dimension. axis 'h': measures x from `a` to `b`, dimension line at y = `at`, extension lines start at y = `from`.
   * axis 'v': measures y from `a` to `b`, dimension line at x = `at`, extension lines start at x = `from`.
   */
  | { kind: 'dim'; axis: 'h' | 'v'; a: number; b: number; at: number; from: number; text?: string; tone?: TextTone }
  | { kind: 'leader'; x1: number; y1: number; x2: number; y2: number; text: string }
  | { kind: 'text'; x: number; y: number; text: string; anchor?: 'start' | 'middle' | 'end'; tone?: TextTone; size?: number };

export interface Sheet {
  title: string;
  /** Up to two short lines under the title. */
  intro: string[];
  shapes: Shape[];
  notes: string[];
  footer?: string;
}

export interface Param {
  key: string;
  label: string;
  unit: string;
  default: number;
  min: number;
  max: number;
  step?: number;
}

export type ParamValues = Record<string, number>;

export interface Template {
  id: string;
  name: string;
  description: string;
  params: Param[];
  build: (values: ParamValues) => Sheet[];
}

export function defaults(t: Template): ParamValues {
  return Object.fromEntries(t.params.map((p) => [p.key, p.default]));
}

export function clampValues(t: Template, values: ParamValues): ParamValues {
  return Object.fromEntries(
    t.params.map((p) => {
      const v = values[p.key];
      return [p.key, typeof v === 'number' && Number.isFinite(v) ? Math.min(p.max, Math.max(p.min, v)) : p.default];
    }),
  );
}

export function fmt(n: number): string {
  return Number(n.toFixed(1)).toString().replace('.', ',');
}
