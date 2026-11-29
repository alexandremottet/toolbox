import type { Bundle } from "@toolbox/b-analysis-collector";
import {
	type Event,
	type EventCategory,
	type Expectation,
	type Reaction,
	eventId,
	loc,
} from "@toolbox/b-analysis-core";
import {
	type MacroDate,
	confounders,
	fomcDates,
	reactionWithModel,
} from "@toolbox/b-analysis-quant";
import type { LlmSession } from "../llm/session";
import {
	type ExplainInput,
	type ExplainOutput,
	ExplainOutputSchema,
	explainPrompt,
	explainSystem,
} from "../prompts";
import {
	EXPLAIN_WORDS,
	type Placed,
	articleText,
	pickExplainArticles,
	splitArticles,
	toSource,
} from "./articles";
import type { EarningsRow, Plan, PlannedEvent } from "./plan";

export const LOW_CONFIDENCE = 0.3;
const NO_SOURCE_CONFIDENCE = 0.1;

const num = (x: number | null | undefined): number | undefined =>
	typeof x === "number" && Number.isFinite(x) ? x : undefined;

export const expectationsOf = (row: EarningsRow | undefined): Expectation[] => {
	if (!row) return [];
	const out: Expectation[] = [];
	const add = (kind: "eps" | "revenue", expected?: number, actual?: number) => {
		if (expected === undefined) return;
		const e: Expectation = { kind, expected };
		if (actual !== undefined) {
			e.actual = actual;
			if (expected !== 0)
				e.surprisePct = (actual - expected) / Math.abs(expected);
		}
		out.push(e);
	};
	add("eps", num(row.epsEstimated), num(row.epsActual));
	add("revenue", num(row.revenueEstimated), num(row.revenueActual));
	return out;
};

const hintOf = (p: PlannedEvent): EventCategory | undefined => {
	const results = p.filings.find((f) => f.items?.includes("2.02"));
	if (results || p.earnings) return "earnings";
	return p.filings.find((f) => f.categoryHint)?.categoryHint;
};

const measure = (
	bundle: Bundle,
	session: string,
	warn: (m: string) => void,
) => {
	try {
		const bench = { symbol: bundle.stock.benchmark, prices: bundle.market };
		const sector =
			bundle.sector && bundle.stock.sectorBenchmark
				? { symbol: bundle.stock.sectorBenchmark, prices: bundle.sector }
				: undefined;
		return reactionWithModel(bundle.prices, bench, sector, session).reaction;
	} catch (e) {
		warn(`reaction ${session}: ${e instanceof Error ? e.message : String(e)}`);
		return undefined;
	}
};

const templateExplanation = (
	ticker: string,
	p: PlannedEvent,
	reaction: Reaction | undefined,
	category: EventCategory,
): ExplainOutput => {
	const d1 = reaction?.ret.d1 ?? 0;
	const pctEn = `${(d1 * 100).toFixed(1)}%`;
	const pctFr = `${(d1 * 100).toFixed(1).replace(".", ",")} %`;
	const what = p.earnings
		? loc(`${ticker} quarterly results`, `Résultats trimestriels de ${ticker}`)
		: loc(`${ticker} moves ${pctEn}`, `${ticker} varie de ${pctFr}`);
	return {
		category,
		title: what,
		summary: loc(
			"No article was found for this session.",
			"Aucun article n’a été trouvé pour cette séance.",
		),
		reasoning: loc(
			"The cause is unclear: there is no source to explain this move.",
			"La cause reste incertaine : aucune source n’explique ce mouvement.",
		),
		expectedImpact: "neutral",
		confidence: NO_SOURCE_CONFIDENCE,
		sourceUrls: [],
	};
};

export interface BuiltEvents {
	events: Event[];
	/** planned event → its event id */
	ids: Map<string, string>;
}

export const buildEvents = async (args: {
	bundle: Bundle;
	plan: Plan;
	placed: Placed[];
	existing: Event[];
	llm: LlmSession;
	warn: (m: string) => void;
}): Promise<BuiltEvents> => {
	const { bundle, plan, placed, existing, llm, warn } = args;
	const ticker = bundle.stock.ticker;
	const byDate = new Map<string, string>();
	for (const e of [...existing].sort((a, b) => a.id.localeCompare(b.id))) {
		if (!byDate.has(e.date)) byDate.set(e.date, e.id);
	}

	const drafts = await Promise.all(
		plan.events.map(async (p) => {
			const reaction = measure(bundle, p.session, warn);
			const articles = pickExplainArticles(
				splitArticles(placed, p.session).around,
			);
			const hint = hintOf(p);
			const input: ExplainInput = {
				ticker,
				name: bundle.stock.name,
				session: p.session,
				...(p.timestamp ? { timestamp: p.timestamp } : {}),
				...(reaction
					? {
							reaction: {
								d1: reaction.ret.d1,
								abnormalD1: reaction.abnormal.d1,
								car: reaction.car,
								zScore: reaction.zScore,
								volumeRatio: reaction.volumeRatio,
							},
						}
					: {}),
				...(p.move?.gap ? { gap: p.move.gapPct } : {}),
				...(p.earnings
					? {
							earnings: {
								date: p.earnings.date,
								...(num(p.earnings.epsActual) !== undefined
									? { epsActual: num(p.earnings.epsActual) }
									: {}),
								...(num(p.earnings.epsEstimated) !== undefined
									? { epsEstimated: num(p.earnings.epsEstimated) }
									: {}),
								...(num(p.earnings.revenueActual) !== undefined
									? { revenueActual: num(p.earnings.revenueActual) }
									: {}),
								...(num(p.earnings.revenueEstimated) !== undefined
									? { revenueEstimated: num(p.earnings.revenueEstimated) }
									: {}),
							},
						}
					: {}),
				...(hint ? { categoryHint: hint } : {}),
				articles: articles.map((a) => ({
					url: a.url,
					title: a.title,
					publisher: a.publisher,
					publishedAt: a.publishedAt,
					kind: a.kind,
					...(a.form ? { form: a.form } : {}),
					...(a.items ? { items: a.items } : {}),
					...(a.categoryHint ? { categoryHint: a.categoryHint } : {}),
					text: articleText(a, EXPLAIN_WORDS),
				})),
			};

			let out: ExplainOutput;
			let analysis: Event["analysis"];
			if (articles.length === 0) {
				out = templateExplanation(
					ticker,
					p,
					reaction,
					hint ?? "other_catalyst",
				);
			} else {
				try {
					const r = await llm.run({
						system: explainSystem(),
						prompt: explainPrompt(input),
						schema: ExplainOutputSchema,
						maxTokens: 2048,
						task: "explain",
						input,
					});
					out = r.value;
					analysis = r.meta;
				} catch (e) {
					warn(
						`explain ${p.session}: ${e instanceof Error ? e.message : String(e)}`,
					);
					out = templateExplanation(
						ticker,
						p,
						reaction,
						hint ?? "other_catalyst",
					);
				}
			}

			const byUrl = new Map(articles.map((a) => [a.url, a]));
			const cited = [...new Set(out.sourceUrls)].flatMap((u) => {
				const a = byUrl.get(u);
				return a ? [a] : [];
			});
			const confidence =
				cited.length === 0
					? Math.min(out.confidence, LOW_CONFIDENCE)
					: out.confidence;
			const id =
				byDate.get(p.session) ??
				eventId(ticker, p.session, out.category, cited[0]?.url ?? "");
			const event: Event = {
				id,
				tickers: [ticker],
				date: p.session,
				...(p.timestamp ? { timestamp: p.timestamp } : {}),
				category: out.category,
				title: out.title,
				summary: out.summary,
				reasoning: out.reasoning,
				sources: cited.map(toSource),
				expectedImpact: out.expectedImpact,
				confidence,
				...(reaction ? { reaction } : {}),
				expectations: expectationsOf(p.earnings),
				confounded: false,
				confoundedBy: [],
				...(analysis ? { analysis } : {}),
			};
			return { p, event };
		}),
	);

	const macro: MacroDate[] = [...bundle.macro, ...fomcDates];
	const mine = new Set(drafts.map((d) => d.event.id));
	const others = [
		...drafts.map((d) => ({ id: d.event.id, sessionDate: d.event.date })),
		...existing
			.filter((e) => !mine.has(e.id))
			.map((e) => ({ id: e.id, sessionDate: e.date })),
	];
	const events = drafts.map(({ event }) => {
		const by = confounders(
			event.date,
			[-1, 1],
			others.filter((o) => o.id !== event.id),
			macro,
			plan.days,
		);
		return { ...event, confounded: by.length > 0, confoundedBy: by };
	});
	return {
		events,
		ids: new Map(drafts.map((d, i) => [d.p.session, (events[i] as Event).id])),
	};
};
