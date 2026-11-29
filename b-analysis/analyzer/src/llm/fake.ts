import { EVENT_CATEGORIES, type EventCategory } from "@toolbox/b-analysis-core";
import { diffCalendarDays } from "@toolbox/b-analysis-quant";
import type {
	ExplainInput,
	PredictInput,
	SharedInput,
	TrendInput,
} from "../prompts";
import { completeWithRepair } from "./json";
import type { Llm, LlmRequest } from "./types";

export type FakeHandler = (req: LlmRequest<unknown>, call: number) => unknown;

export interface FakeLlm extends Llm {
	readonly calls: { task?: string; prompt: string; input?: unknown }[];
}

const CONFIDENCE = 0.3;

const pctEn = (x: number) => `${(Math.abs(x) * 100).toFixed(1)}%`;
const pctFr = (x: number) =>
	`${(Math.abs(x) * 100).toFixed(1).replace(".", ",")} %`;

const isCategory = (c: string | undefined): c is EventCategory =>
	c !== undefined && (EVENT_CATEGORIES as readonly string[]).includes(c);

const fakeExplain = (i: ExplainInput) => {
	const d1 = i.reaction?.d1 ?? 0;
	const up = d1 >= 0;
	const first = i.articles[0];
	const category = isCategory(i.categoryHint)
		? i.categoryHint
		: i.earnings
			? "earnings"
			: "other_catalyst";
	return {
		category,
		title: {
			en: `${i.ticker} ${up ? "rises" : "falls"} ${pctEn(d1)} on ${i.session}`,
			fr: `${i.ticker} ${up ? "progresse" : "recule"} de ${pctFr(d1)} le ${i.session}`,
		},
		summary: {
			en: first ? `Coverage that day: ${first.title}.` : "No coverage found.",
			fr: first
				? `À la une ce jour-là : ${first.title}.`
				: "Aucun article trouvé.",
		},
		reasoning: {
			en: `Automatic placeholder: the move is linked to the ${category} news of the session.`,
			fr: `Explication provisoire : le mouvement est rattaché à l’actualité « ${category} » de la séance.`,
		},
		expectedImpact: d1 > 0 ? "up" : d1 < 0 ? "down" : "neutral",
		confidence: CONFIDENCE,
		sourceUrls: i.articles.slice(0, 2).map((a) => a.url),
	};
};

const FORWARD = /\b(will|expects?|expected to|should|forecasts?|sees)\b/i;
const UP =
	/\b(rise|rises|gain|gains|climb|jump|beat|grow|outperform|higher|rally)\b/i;
const DOWN = /\b(fall|falls|drop|decline|miss|cut|lower|underperform|slump)\b/i;

const fakePredict = (i: PredictInput) =>
	i.articles.flatMap((a) =>
		a.text
			.split(/(?<=[.!?])\s+/)
			.filter((s) => FORWARD.test(s) && (UP.test(s) || DOWN.test(s)))
			.slice(0, 2)
			.map((quote) => {
				const up = UP.test(quote);
				const quarter =
					/\bquarter\b/i.test(quote) && a.nextEarningsDate
						? diffCalendarDays(a.nextEarningsDate, a.publishedAt.slice(0, 10))
						: undefined;
				return {
					sourceUrl: a.url,
					quote,
					claim: {
						en: `${a.publisher} expects ${i.ticker} to ${up ? "rise" : "fall"}.`,
						fr: `${a.publisher} anticipe une ${up ? "hausse" : "baisse"} de ${i.ticker}.`,
					},
					direction: up ? "up" : "down",
					horizonDays: /next year/i.test(quote)
						? 365
						: quarter && quarter > 0
							? quarter
							: 90,
					confidence: CONFIDENCE,
				};
			}),
	);

const fakeTrend = (i: TrendInput) => {
	const up = i.direction === "up";
	const drivers = i.drivers.map((d) => d.title).slice(0, 3);
	return {
		reason: {
			en: `${i.ticker} ${up ? "rose" : "fell"} ${pctEn(i.changePct)} from ${i.start} to ${i.end}${drivers.length ? `; main events: ${drivers.join("; ")}` : ""}.`,
			fr: `${i.ticker} a ${up ? "gagné" : "perdu"} ${pctFr(i.changePct)} du ${i.start} au ${i.end}${drivers.length ? ` ; principaux événements : ${drivers.join(" ; ")}` : ""}.`,
		},
	};
};

const fakeShared = (i: SharedInput) => {
	const first = i.events[0]?.title ?? "";
	return {
		commonReason: {
			en: `${i.tickers.join(" and ")} moved ${i.direction} together${first ? `: ${first}` : ""}.`,
			fr: `${i.tickers.join(" et ")} ont évolué ensemble à la ${i.direction === "up" ? "hausse" : "baisse"}${first ? ` : ${first}` : ""}.`,
		},
	};
};

export const fakeAnswer = (req: LlmRequest<unknown>): unknown => {
	switch (req.task) {
		case "explain":
			return fakeExplain(req.input as ExplainInput);
		case "predict":
			return fakePredict(req.input as PredictInput);
		case "trend":
			return fakeTrend(req.input as TrendInput);
		case "shared":
			return fakeShared(req.input as SharedInput);
		default:
			throw new Error("fake LLM: no handler answer and no known task");
	}
};

/**
 * Deterministic LLM for tests and `BANA_LLM=fake`. The handler may return an object, a raw
 * text answer (to exercise parsing and repair), or undefined to use the built-in answer.
 */
export const createFakeLlm = (handler?: FakeHandler): FakeLlm => {
	const calls: FakeLlm["calls"] = [];
	return {
		name: "fake",
		calls,
		complete: (req) =>
			completeWithRepair(async (prompt) => {
				const r = { ...req, prompt } as LlmRequest<unknown>;
				calls.push({ task: req.task, prompt, input: req.input });
				const answer = handler?.(r, calls.length - 1) ?? fakeAnswer(r);
				return typeof answer === "string" ? answer : JSON.stringify(answer);
			}, req),
	};
};
