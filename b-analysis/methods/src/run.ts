import type {
	MethodsSummary,
	PriceBar,
	Signal,
	SignalsFile,
} from "@toolbox/b-analysis-core";
import {
	createScorer,
	marketRegime,
	regimeSpans,
	sortedBars,
} from "@toolbox/b-analysis-quant";
import { analystConsensus } from "./analystConsensus";
import { articles } from "./articles";
import { catalystQuality } from "./catalystQuality";
import { earningsScore } from "./earningsScore";
import { moveCohortSignals, studyMoves } from "./moveCohort";
import { newsFailureSignals, newsFailures } from "./newsFailure";
import { pead } from "./pead";
import { prepare } from "./prepare";
import { scoreDraft } from "./score";
import { summarize } from "./summary";
import type { Draft, StockInput } from "./types";

export interface RunInput {
	stocks: StockInput[];
	/** benchmark bars (SPY): market model, regime and alpha */
	market: PriceBar[];
	benchmark: string;
	/** last day of data the judge may read */
	asOf: string;
	generatedAt: string;
	notes?: Record<string, string[]>;
}

export interface RunOutput {
	files: SignalsFile[];
	summary: MethodsSummary;
}

const PER_STOCK = [
	articles,
	earningsScore,
	pead,
	catalystQuality,
	analystConsensus,
];

export function runMethods(run: RunInput): RunOutput {
	const market = sortedBars(run.market);
	const regime = marketRegime(market);
	const prepared = run.stocks.map((s) => {
		const input = prepare(s);
		return { input, scorer: createScorer(input.sorted, market) };
	});
	const moves = studyMoves(prepared, market, run.asOf);
	const cohort = moveCohortSignals(moves);

	const files: SignalsFile[] = [];
	const all: Signal[] = [];
	for (const { input, scorer } of prepared) {
		const failures = newsFailures(input, market);
		const from = input.stock.analyzedFrom ?? "0000-00-00";
		const drafts: Draft[] = [
			...PER_STOCK.flatMap((m) => m.draft(input)),
			...newsFailureSignals(input, failures),
			...cohort.filter((d) => d.ticker === input.stock.ticker),
		].filter((d) => d.asOf >= from && d.asOf <= run.asOf);
		const signals = drafts
			.map((d) => scoreDraft(d, scorer, regime, run.asOf))
			.sort((a, b) =>
				a.asOf !== b.asOf
					? a.asOf < b.asOf
						? -1
						: 1
					: a.methodId !== b.methodId
						? a.methodId < b.methodId
							? -1
							: 1
						: a.horizon - b.horizon,
			);
		all.push(...signals);
		files.push({
			ticker: input.stock.ticker,
			generatedAt: run.generatedAt,
			asOf: run.asOf,
			signals,
			newsFailures: failures.filter((f) => f.period >= from.slice(0, 4)),
			notes: run.notes?.[input.stock.ticker] ?? [],
		});
	}

	const tickers = prepared.map((p) => p.input.stock.ticker);
	const bars = Object.fromEntries(
		prepared.map((p) => [p.input.stock.ticker, p.input.sorted]),
	);
	const firstFrom =
		prepared.map((p) => p.input.stock.analyzedFrom ?? "").sort()[0] ?? "";
	return {
		files,
		summary: {
			generatedAt: run.generatedAt,
			asOf: run.asOf,
			benchmark: run.benchmark,
			tickers,
			horizons: [...new Set(all.map((s) => s.horizon))].sort((a, b) => a - b),
			stats: summarize(all, tickers, bars, market, run.asOf),
			regime: regimeSpans(regime.filter((d) => d.date >= firstFrom)),
			notes: Object.entries(run.notes ?? {}).flatMap(([t, ns]) =>
				ns.map((n) => `${t}: ${n}`),
			),
		},
	};
}
