/** Uppercase without accents: the form bank labels use. */
export const normalizeText = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

export const titleCase = (s: string) =>
  s.toLowerCase().replace(/(^|[\s.'-])([a-zà-ÿ])/g, (_, sep: string, c: string) => sep + c.toUpperCase());

/** Equal tokens, or one is a 3+ letter prefix of the other (bank labels truncate words). */
export const tokenMatch = (a: string, b: string) => a === b || (a.length >= 3 && b.startsWith(a)) || (b.length >= 3 && a.startsWith(b));

const LEGAL_FORMS = /^(SAS|SASU|SARL|SA|EURL|SNC|SCI|ETS|STE|SOC|GMBH|LTD|LIMITED|INC|LLC|BV|SPA|ET|DE|DU|DES|LA|LE|LES|AU|AUX|L|D)$/;

/** Share of query tokens found in candidate (truncation-tolerant), ignoring legal forms / articles. */
export function nameSimilarity(query: string, candidate: string): number {
  const tok = (s: string) =>
    normalizeText(s)
      .split(/[^A-Z0-9]+/)
      .filter((t) => t.length >= 2 && !LEGAL_FORMS.test(t));
  const q = tok(query);
  const c = tok(candidate);
  if (!q.length || !c.length) return 0;
  return q.filter((t) => c.some((x) => tokenMatch(t, x))).length / q.length;
}
