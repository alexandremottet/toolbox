import type { Bundle } from "@toolbox/b-analysis-collector";
import { type Prediction, StockSchema } from "@toolbox/b-analysis-core";
import type { DictionaryWriter } from "@toolbox/b-analysis-store";
import { type LlmSession, createLlmSession } from "./llm/session";
import { placeArticles } from "./pipeline/articles";
import { buildEvents } from "./pipeline/events";
import { recomputeGroup } from "./pipeline/groups";
import { planEvents } from "./pipeline/plan";
import { extractPredictions, scoreAll } from "./pipeline/predictions";
import { pricesFile } from "./pipeline/prices";
import { buildTrends } from "./pipeline/trends";
import type { AnalyzeDeps, AnalyzeReport } from "./types";

const SCORED = new Set(["right", "wrong", "partly"]);

export const fmpCallsOf = (bundle: Bundle): number => {
	const n = (bundle as { fmpCalls?: unknown }).fmpCalls;
	return typeof n === "number" ? n : 0;
};

const groupsOf = async (
	store: DictionaryWriter,
	ticker: string,
): Promise<string[]> => {
	const index = await store.index();
	return index.groups
		.filter((g) => g.members.includes(ticker))
		.map((g) => g.id);
};

/** Explains, extracts, scores and writes one stock from a pass-2 bundle. */
export const analyze = async (
	bundle: Bundle,
	deps: AnalyzeDeps,
	session?: LlmSession,
): Promise<AnalyzeReport> => {
	const { store, asOf } = deps;
	const log = deps.log ?? (() => {});
	const now = deps.now ?? (() => new Date());
	const llm =
		session ??
		createLlmSession(deps.llm, {
			cacheDir: deps.cacheDir,
			reanalyze: deps.reanalyze,
			now,
		});
	const warnings: string[] = [];
	const warn = (m: string) => {
		if (!warnings.includes(m)) warnings.push(m);
		log(`warning: ${m}`);
	};
	const ticker = bundle.stock.ticker;

	const plan = planEvents(bundle, asOf);
	log(`${ticker}: ${plan.events.length} sessions to explain`);
	const placed = placeArticles(bundle.news, plan.market, plan.days);
	const existingEvents = await store.events(ticker);

	const built = await buildEvents({
		bundle,
		plan,
		placed,
		existing: existingEvents,
		llm,
		warn,
	});
	const eventResult = await store.upsertEvents(ticker, built.events);
	log(`${ticker}: events +${eventResult.added} ~${eventResult.updated}`);

	const extracted = await extractPredictions({
		bundle,
		plan,
		placed,
		eventIds: built.ids,
		llm,
		warn,
	});
	const fresh = new Set(extracted.map((p) => p.id));
	const pending = (await store.predictions(ticker)).filter(
		(p) => p.verdict === "pending" && !fresh.has(p.id),
	);
	const scored: Prediction[] = scoreAll(
		bundle,
		plan,
		[...extracted, ...pending],
		asOf,
		warn,
	);
	const predResult = await store.upsertPredictions(ticker, scored);
	const scoredCount = scored.filter((p) => SCORED.has(p.verdict)).length;
	log(
		`${ticker}: predictions +${predResult.added} ~${predResult.updated}, ${scoredCount} scored`,
	);

	const trends = await buildTrends({
		bundle,
		events: await store.events(ticker),
		existing: await store.trends(ticker),
		llm,
		warn,
	});
	await store.replaceTrends(ticker, trends);

	await store.writePrices(pricesFile(bundle, await store.prices(ticker)));

	const stored = await store.stock(ticker);
	const base = StockSchema.parse({ ...bundle.stock, ...(stored ?? {}) });
	const analyzedFrom =
		base.analyzedFrom && base.analyzedFrom < bundle.range.from
			? base.analyzedFrom
			: bundle.range.from;
	await store.upsertStock({
		...base,
		lastAnalyzedAt: now().toISOString(),
		analyzedFrom,
	});

	let shared = 0;
	if (deps.groups !== false) {
		for (const g of await groupsOf(store, ticker))
			shared += await recomputeGroup(store, g, llm, warn);
	}

	return {
		ticker,
		moves: plan.events.length,
		events: eventResult,
		predictions: { ...predResult, scored: scoredCount },
		trends: trends.length,
		sharedTrends: shared,
		llmCalls: llm.stats.calls,
		llmCacheHits: llm.stats.cacheHits,
		fmpCalls: fmpCallsOf(bundle),
		warnings,
	};
};
