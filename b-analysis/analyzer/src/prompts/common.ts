import { GLOSSARY, METHOD_TERMS } from "@toolbox/b-analysis-core";

/** Bump to invalidate every cached LLM answer. */
export const PROMPT_VERSION = "analyzer-v1";

const VOCABULARY = Object.entries(GLOSSARY)
	.filter(([k]) => !METHOD_TERMS.includes(k))
	.map(([, e]) => e)
	.map((e) => `- ${e.term.en} = ${e.term.fr}`)
	.join("\n");

export const LANGUAGE_RULES = `Language:
- Every text field is an object {"en": "...", "fr": "..."}.
- English: plain, precise market English.
- French: write it as a French financial journalist would, not as a literal translation. Use French number style (3,4 %, 1 000 €) and the usual French market terms.
- Use this vocabulary (English = French):
${VOCABULARY}`;

export const JSON_ONLY =
	"Answer with the JSON only: no prose before or after it, no code fences.";

export const pct = (x: number | undefined): string =>
	x === undefined || !Number.isFinite(x) ? "n/a" : `${(x * 100).toFixed(2)}%`;
