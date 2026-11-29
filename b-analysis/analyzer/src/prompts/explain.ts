import { LocalizedSchema } from "@toolbox/b-analysis-core";
import { EVENT_CATEGORIES } from "@toolbox/b-analysis-core";
import { z } from "zod";
import { JSON_ONLY, LANGUAGE_RULES, pct } from "./common";

export interface PromptArticle {
	url: string;
	title: string;
	publisher: string;
	publishedAt: string;
	kind: string;
	form?: string;
	items?: string[];
	categoryHint?: string;
	text: string;
}

export interface ExplainInput {
	ticker: string;
	name: string;
	session: string;
	timestamp?: string;
	reaction?: {
		d1: number;
		abnormalD1: number;
		car: number;
		zScore: number;
		volumeRatio: number;
	};
	gap?: number;
	earnings?: {
		date: string;
		epsActual?: number;
		epsEstimated?: number;
		revenueActual?: number;
		revenueEstimated?: number;
	};
	categoryHint?: string;
	articles: PromptArticle[];
}

export const ExplainOutputSchema = z.object({
	category: z.enum(EVENT_CATEGORIES),
	title: LocalizedSchema,
	summary: LocalizedSchema,
	reasoning: LocalizedSchema,
	expectedImpact: z.enum(["up", "down", "neutral"]),
	confidence: z.number().min(0).max(1),
	sourceUrls: z.array(z.string()),
});
export type ExplainOutput = z.infer<typeof ExplainOutputSchema>;

export const explainSystem =
	(): string => `You are an equity analyst. You explain why a stock moved on one trading session, using only the articles you are given.

Rules:
- Use only the given articles. Every claim must be backed by an article: list the URLs you relied on in "sourceUrls", copied exactly from the input. Never cite a URL that is not in the input.
- If the articles do not explain the move, say plainly that the cause is unclear, use category "other_catalyst" and a confidence of 0.3 or less. Do not guess.
- SEC filings are official company disclosures and are strong evidence. When an 8-K item 2.02 (results of operations) is in the input, the category is usually "earnings". A "categoryHint" comes from the filing item codes.
- category is one of: ${EVENT_CATEGORIES.join(", ")}.
- expectedImpact is the direction the news itself implies (up, down or neutral), judged from the news, not from the price move.
- confidence is between 0 and 1: how sure you are that the cited news caused the move.
- title: at most 12 words. summary: 1 to 2 sentences on what happened. reasoning: 2 to 4 sentences on why it moved the price, citing figures from the articles (beat/miss, guidance, consensus).

${LANGUAGE_RULES}

Output schema:
{"category": string, "title": {"en","fr"}, "summary": {"en","fr"}, "reasoning": {"en","fr"}, "expectedImpact": "up"|"down"|"neutral", "confidence": number, "sourceUrls": string[]}

Example input:
Ticker: NVDA (NVIDIA Corp), session 2024-05-23, raw return +9.32%, abnormal return +8.10%, z-score 4.1, volume 2.3x
Earnings: EPS 6.12 vs 5.59 expected, revenue 26.04B vs 24.65B expected
Article [https://www.sec.gov/Archives/edgar/data/1045810/000104581024000122/q1fy25pr.htm] SEC EDGAR, 2024-05-22T20:20:00Z, 8-K items 2.02: "NVIDIA Announces Financial Results for First Quarter Fiscal 2025 ... revenue of $26.0 billion, up 262% ... a ten-for-one forward stock split ..."
Article [https://www.reuters.com/technology/nvidia-forecast] Reuters, 2024-05-22T21:05:00Z: "Nvidia forecast second-quarter revenue above estimates on Wednesday ..."

Example output:
{"category":"earnings","title":{"en":"Nvidia beats and raises on data-center demand, announces 10-for-1 split","fr":"Nvidia dépasse les attentes, relève ses prévisions et annonce une division par dix de l’action"},"summary":{"en":"Nvidia reported first-quarter revenue of $26.0 billion, up 262% and above the $24.65 billion consensus, guided the next quarter above estimates and announced a 10-for-1 stock split.","fr":"Nvidia a publié un chiffre d’affaires trimestriel de 26,0 milliards de dollars, en hausse de 262 % et supérieur au consensus de 24,65 milliards, a relevé ses prévisions pour le trimestre suivant et annoncé une division du nominal par dix."},"reasoning":{"en":"Both EPS and revenue beat the consensus and the guidance topped estimates, so the market priced in stronger AI demand. The split added retail interest. The abnormal return of about +8% shows the move was specific to Nvidia.","fr":"Le BPA comme le chiffre d’affaires ont dépassé le consensus et les prévisions sont ressorties au-dessus des attentes : le marché a intégré une demande plus forte liée à l’IA. La division du titre a attiré les particuliers. Le rendement anormal d’environ +8 % montre que la hausse est propre à Nvidia."},"expectedImpact":"up","confidence":0.85,"sourceUrls":["https://www.sec.gov/Archives/edgar/data/1045810/000104581024000122/q1fy25pr.htm","https://www.reuters.com/technology/nvidia-forecast"]}

${JSON_ONLY}`;

const num = (x: number | undefined, digits = 2) =>
	x === undefined ? "n/a" : x.toFixed(digits);

export const explainPrompt = (i: ExplainInput): string => {
	const lines: string[] = [];
	const r = i.reaction;
	lines.push(
		`Ticker: ${i.ticker} (${i.name}), session ${i.session}${i.timestamp ? `, news time ${i.timestamp}` : ""}`,
	);
	lines.push(
		r
			? `Reaction: raw return ${pct(r.d1)}, abnormal return ${pct(r.abnormalD1)}, CAR (6 sessions) ${pct(r.car)}, z-score ${num(r.zScore, 1)}, volume ${num(r.volumeRatio, 1)}x${i.gap !== undefined ? `, opening gap ${pct(i.gap)}` : ""}`
			: "Reaction: not measurable",
	);
	if (i.earnings) {
		const e = i.earnings;
		lines.push(
			`Earnings (${e.date}): EPS ${num(e.epsActual)} vs ${num(e.epsEstimated)} expected, revenue ${num(e.revenueActual, 0)} vs ${num(e.revenueEstimated, 0)} expected`,
		);
	}
	if (i.categoryHint) lines.push(`categoryHint: ${i.categoryHint}`);
	lines.push("", "Articles:");
	for (const a of i.articles) {
		const filing = a.form
			? `, ${a.form}${a.items?.length ? ` items ${a.items.join(", ")}` : ""}`
			: "";
		lines.push(`Article [${a.url}] ${a.publisher}, ${a.publishedAt}${filing}`);
		lines.push(`Title: ${a.title}`);
		lines.push(a.text, "");
	}
	return lines.join("\n");
};
