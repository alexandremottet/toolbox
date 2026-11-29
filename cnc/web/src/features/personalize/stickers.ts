// Sticker sheet model: one sticker per bound physical key, sized in mm.
import { shortActionLabel, type CncData, type KeyAction, type KeyBinding, type KeyDisplay } from '@toolbox/cnc-core';
import { contrastText, keyFace, keyInfos, resolveFill } from './keyState';
import { isBindable, KEYS, keyTitle } from './layout';

export interface Sticker {
  code: string;
  legend: string;
  fill: string;
  fg: string;
  /** Big text, split in at most two lines; empty for a key without action or an icon-only face. */
  lines: string[];
  /** Icon action and display mode; absent for a key without action. */
  action?: KeyAction;
  display?: KeyDisplay;
  /** Modifier combos, e.g. "⇧ Y+". */
  combos: string[];
  /** Height factor vs the configured sticker: the function row keys are shorter than wide. */
  hScale: number;
}

const modSymbols = (b: KeyBinding) => `${b.ctrl ? '⌃' : ''}${b.alt ? '⌥' : ''}${b.shift ? '⇧' : ''}${b.meta ? '⌘' : ''}`;

export function splitLabel(label: string): string[] {
  const words = label.split(' ');
  if (label.length <= 6 || words.length < 2) return [label];
  let best = 1;
  for (let i = 1; i < words.length; i++) if (Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length) < Math.abs(words.slice(0, best).join(' ').length - words.slice(best).join(' ').length)) best = i;
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
}

/** Font size (mm) that fits the lines inside a w×h sticker; `share` is the height fraction left to the text. */
export function fitFont(lines: string[], w: number, h: number, share = 1): number {
  const longest = Math.max(1, ...lines.map((l) => [...l].length));
  const byW = (w * 0.86) / (longest * 0.62);
  const byH = (h * 0.6 * share) / (lines.length * 1.1);
  return Math.max(1.6, Math.min(byW, byH, h * 0.42 * share, 9));
}

export function buildStickers(data: CncData, includeEmpty: boolean): Sticker[] {
  const infos = keyInfos(data.settings.keymap);
  const out: Sticker[] = [];
  for (const d of KEYS) {
    if (!d.code) continue;
    const info = infos.get(d.code);
    if (!info && !(includeEmpty && isBindable(d))) continue;
    const face = info ? keyFace(d.code, data, info) : null;
    const fill = resolveFill(data, d.code, info?.primary.action).color;
    out.push({
      code: d.code,
      legend: keyTitle(d),
      fill,
      fg: contrastText(fill),
      lines: face && face.display !== 'icon' ? splitLabel(face.text) : [],
      action: face?.action,
      display: face?.display,
      hScale: Math.min(1, d.h),
      combos: (info?.others ?? []).map((b) => `${modSymbols(b)} ${shortActionLabel(b.action, data)}`.trim()),
    });
  }
  return out;
}
