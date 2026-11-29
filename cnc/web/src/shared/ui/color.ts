/** Black or white text, whichever contrasts more with the #rrggbb fill (WCAG crossover). */
export function contrastText(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
  return lum > 0.179 ? '#111111' : '#ffffff';
}

/** CSS vars of the user colour: accent (buttons, active tab…) and selection highlight. */
export function accentVars(hex: string): Record<string, string> {
  const soft = (pct: number) => `color-mix(in srgb, ${hex} ${pct}%, transparent)`;
  return { '--c-accent': hex, '--c-accent-fg': contrastText(hex), '--c-accent-soft': soft(18), '--c-hl': hex, '--c-hl-soft': soft(22) };
}
