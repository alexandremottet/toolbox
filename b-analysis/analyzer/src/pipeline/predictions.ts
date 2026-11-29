import type { Bundle } from "@toolbox/b-analysis-collector";
import { type Prediction, predictionId } from "@toolbox/b-analysis-core";
import {
	type Actuals,
	addCalendarDays,
	localDateTime,
	scorePrediction,
} from "@toolbox/b-analysis-quant";
import type { LlmSession } from "../llm/session";
import {
	type PredictInput,
	PredictOutputSchema,
	type PredictionItem,
	predictPrompt,
	predictSystem,
} from "../prompts";
import {
	PREDICT_WORDS,
	type Placed,
	articleText,
	splitArticles,
	toSource,
} from "./articles";
import { LOW_CONFIDENCE } from "./events";
import type { Plan } from "./plan";

export const PREDICT_BATCH = 5;

const normalize = (s: string) =>
	s
		.toLowerCase()
		.replace(/[‘’]/g, "'")
		.replace(/[“”]/g, '"')
		.replace(/\s+/g, " ")
		.trim();

/** Every article that is "before" some planned event, linked to the first event it precedes. */
export const beforeArticles = (
	plan: Plan,
	placed: Placed[],
): { placed: Placed; eventSession: string }[] => {
	const out = new Map<string, { placed: Placed; eventSession: string }>();
	for (const e of plan.events) {
		for (const p of splitArticles(placed, e.session).before) {
			if (!out.has(p.article.id))
				out.set(p.article.id, { placed: p, eventSession: e.session });
		}
	}
	return [...out.values()].sort((a, b) =>
		a.placed.article.publishedAt.localeCompare(b.placed.article.publishedAt),
	);
};

const nextEarnings = (bundle: Bundle, date: string): string | undefined =>
	bundle.earnings
		.map((r) => r.date)
		.filter((d) => d > date)
		.sort()[0];

export const extractPredictions = async (args: {
	bundle: Bundle;
	plan: Plan;
	placed: Placed[];
	eventIds: Map<string, string>;
	llm: LlmSession;
	warn: (m: string) => void;
}): Promise<Prediction[]> => {
	const { bundle, plan, placed, eventIds, llm, warn } = args;
	const before = beforeArticles(plan, placed);
	const batches: (typeof before)[] = [];
	for (let i = 0; i < before.length; i += PREDICT_BATCH)
		batches.push(before.slice(i, i + PREDICT_BATCH));

	const results = await Promise.all(
		batches.map(async (batch) => {
			const texts = new Map(
				batch.map((b) => [
					b.placed.article.url,
					articleText(b.placed.article, PREDICT_WORDS),
				]),
			);
			const input: PredictInput = {
				ticker: bundle.stock.ticker,
				name: bundle.stock.name,
				articles: batch.map(({ placed: { article: a, localDate } }) => {
					const next = nextEarnings(bundle, localDate);
					return {
						url: a.url,
						title: a.title,
						publisher: a.publisher,
						publishedAt: a.publishedAt,
						...(next ? { nextEarningsDate: next } : {}),
						text: texts.get(a.url) ?? "",
					};
				}),
			};
			let items: PredictionItem[];
			try {
				items = (
					await llm.run({
						system: predictSystem(),
						prompt: predictPrompt(input),
						schema: PredictOutputSchema,
						maxTokens: 4096,
						task: "predict",
						input,
					})
				).value;
			} catch (e) {
				warn(`predict: ${e instanceof Error ? e.message : String(e)}`);
				return [];
			}
			const byUrl = new Map(batch.map((b) => [b.placed.article.url, b]));
			return items.flatMap((it): Prediction[] => {
				const b = byUrl.get(it.sourceUrl);
				if (!b) return [];
				if (it.direction === "neutral" && !it.target) return [];
				const a = b.placed.article;
				const haystack = normalize(
					`${a.title} ${texts.get(a.url) ?? ""} ${a.body ?? ""}`,
				);
				const quoted = haystack.includes(normalize(it.quote));
				const eventId = eventIds.get(b.eventSession);
				const p: Prediction = {
					id: predictionId(a.url, it.quote),
					ticker: bundle.stock.ticker,
					source: toSource(a),
					claim: it.claim,
					quote: it.quote,
					direction: it.direction,
					horizonDays: Math.max(1, Math.round(it.horizonDays)),
					confidence: quoted
						? it.confidence
						: Math.min(it.confidence, LOW_CONFIDENCE),
					verdict: "pending",
					...(eventId ? { eventId } : {}),
				};
				if (it.target) {
					p.target = {
						metric: it.target.metric,
						value: it.target.value,
						...(it.target.currency ? { currency: it.target.currency } : {}),
					};
				}
				return [p];
			});
		}),
	);
	const unique = new Map<string, Prediction>();
	for (const p of results.flat()) if (!unique.has(p.id)) unique.set(p.id, p);
	return [...unique.values()];
};

const actualsFor = (
	bundle: Bundle,
	p: Prediction,
	published: string,
): Actuals | undefined => {
	if (p.target?.metric !== "eps" && p.target?.metric !== "revenue")
		return undefined;
	const horizonEnd = addCalendarDays(published, p.horizonDays);
	const rows = bundle.earnings
		.filter(
			(r) =>
				r.date > published && r.epsActual !== null && r.epsActual !== undefined,
		)
		.sort(
			(a, b) =>
				Math.abs(Date.parse(a.date) - Date.parse(horizonEnd)) -
				Math.abs(Date.parse(b.date) - Date.parse(horizonEnd)),
		);
	const r = rows[0];
	if (!r) return undefined;
	const out: Actuals = {};
	if (typeof r.epsActual === "number") out.eps = r.epsActual;
	if (typeof r.revenueActual === "number") out.revenue = r.revenueActual;
	if (typeof r.epsEstimated === "number") out.epsExpected = r.epsEstimated;
	if (typeof r.revenueEstimated === "number")
		out.revenueExpected = r.revenueEstimated;
	return out;
};

/** Scores against the bundle's prices up to asOf. Leaves a prediction as it is when the prices don't reach back far enough. */
export const scoreAll = (
	bundle: Bundle,
	plan: Plan,
	predictions: Prediction[],
	asOf: string,
	warn: (m: string) => void,
): Prediction[] => {
	const first = plan.days[0];
	return predictions.map((p) => {
		const published = localDateTime(p.source.publishedAt, plan.market.tz).date;
		if (!first || published <= first) return p;
		try {
			return scorePrediction(
				p,
				bundle.prices,
				bundle.market,
				asOf,
				actualsFor(bundle, p, published),
				{
					market: plan.market,
				},
			);
		} catch (e) {
			warn(`score ${p.id}: ${e instanceof Error ? e.message : String(e)}`);
			return p;
		}
	});
};
