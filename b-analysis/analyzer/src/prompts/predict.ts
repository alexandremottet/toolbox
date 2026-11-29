import { LocalizedSchema } from "@toolbox/b-analysis-core";
import { z } from "zod";
import { JSON_ONLY, LANGUAGE_RULES } from "./common";

export interface PredictArticle {
	url: string;
	title: string;
	publisher: string;
	publishedAt: string;
	nextEarningsDate?: string;
	text: string;
}

export interface PredictInput {
	ticker: string;
	name: string;
	articles: PredictArticle[];
}

export const PredictionItemSchema = z.object({
	sourceUrl: z.string(),
	quote: z.string().min(1),
	claim: LocalizedSchema,
	direction: z.enum(["up", "down", "neutral"]),
	horizonDays: z.coerce.number().positive(),
	target: z
		.object({
			metric: z.enum(["price", "eps", "revenue", "other"]),
			value: z.number(),
			currency: z.string().nullish(),
		})
		.nullish(),
	confidence: z.number().min(0).max(1),
});
export type PredictionItem = z.infer<typeof PredictionItemSchema>;

export const PredictOutputSchema = z.union([
	z.array(PredictionItemSchema),
	z
		.object({ predictions: z.array(PredictionItemSchema) })
		.transform((o) => o.predictions),
]);

export const predictSystem =
	(): string => `You extract forward-looking claims about one stock from news articles, so they can be checked later against what really happened.

Rules:
- Keep only claims about this stock (its price, EPS, revenue, or a business outcome that moves the price) that give a direction and a horizon.
- Horizon in calendar days: explicit ("in six months" = 182), or implied: "this quarter" = days until the article's next earnings date, "next year" or "by year-end next year" = 365, "by year-end" = days to 31 December, "near term" = 30. A price target from an analyst without a horizon = 365.
- direction is "up" or "down" for the stock or the metric. Use "neutral" only with a target value. Drop hedged claims without a direction ("could go either way", "remains to be seen").
- quote is the exact sentence from the article, copied verbatim. sourceUrl is the article URL, copied exactly from the input.
- target (optional): {"metric": "price"|"eps"|"revenue"|"other", "value": number, "currency": "USD"}. Revenue in units (not billions).
- confidence: how clearly the article makes the claim (0 to 1).
- Statements about the past are not predictions. Return [] when there is none.

${LANGUAGE_RULES}

Output: a JSON array of {"sourceUrl", "quote", "claim": {"en","fr"}, "direction", "horizonDays", "target"?, "confidence"}.

Example input:
Article [https://www.barrons.com/articles/asml-target] Barron's, 2024-03-01T14:00:00Z, next earnings 2024-04-17
Title: ASML gets a new Street-high target
Text: Bernstein raised its price target on ASML to $1,150 and expects the shares to outperform over the next 12 months. Demand could recover or stay weak, it said.

Example output:
[{"sourceUrl":"https://www.barrons.com/articles/asml-target","quote":"Bernstein raised its price target on ASML to $1,150 and expects the shares to outperform over the next 12 months.","claim":{"en":"Bernstein expects ASML to rise to $1,150 within 12 months.","fr":"Bernstein voit l’action ASML grimper jusqu’à 1 150 $ d’ici douze mois."},"direction":"up","horizonDays":365,"target":{"metric":"price","value":1150,"currency":"USD"},"confidence":0.8}]

${JSON_ONLY}`;

export const predictPrompt = (i: PredictInput): string => {
	const lines = [`Ticker: ${i.ticker} (${i.name})`, ""];
	for (const a of i.articles) {
		lines.push(
			`Article [${a.url}] ${a.publisher}, ${a.publishedAt}${a.nextEarningsDate ? `, next earnings ${a.nextEarningsDate}` : ""}`,
		);
		lines.push(`Title: ${a.title}`);
		lines.push(`Text: ${a.text}`, "");
	}
	return lines.join("\n");
};
