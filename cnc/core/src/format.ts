// G-code text helpers.

/** Max 3 decimals, no trailing zeros, never `-0`. */
export function formatNumber(n: number): string {
  const r = Math.round(n * 1000) / 1000;
  return r === 0 ? '0' : String(r);
}

/** Text safe inside a GRBL comment: ASCII only, no parentheses nor realtime chars (? ! ~). */
export function sanitizeComment(text: string): string {
  return text
    .replace(/×/g, 'x')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\x20-\x7e]/g, ' ')
    .replace(/[()?!~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** `(text)` or '' when nothing remains. */
export function gcodeComment(text: string): string {
  const t = sanitizeComment(text);
  return t ? `(${t})` : '';
}

/** `(MSG, text)`: GRBL echoes it as `[MSG:text]`, so the pause overlay can show it. */
export function gcodeMessage(text: string): string {
  const t = sanitizeComment(text);
  return t ? `(MSG, ${t})` : '';
}
