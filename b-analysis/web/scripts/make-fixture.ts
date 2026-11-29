// Builds web/fixtures/dictionary with the real store writer, so the layout is always valid.
// Run: node --experimental-strip-types scripts/make-fixture.ts
import { rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type {
	Event,
	Localized,
	Prediction,
	PriceBar,
	Reaction,
	Stock,
	Trend,
} from "@toolbox/b-analysis-core";
import { runMethods } from "@toolbox/b-analysis-methods";
import { createFsStore } from "@toolbox/b-analysis-store";
import {
	AAPL_EVENTS,
	ASML_EVENTS,
	type EventSpec,
	NVDA_EVENTS,
} from "./fixture/events.ts";
import { PREDICTIONS, type PredictionSpec } from "./fixture/predictions.ts";
import {
	AAPL,
	ASML,
	NVDA,
	type Series,
	buildSeries,
	toPricesFile,
} from "./fixture/prices.ts";

const root = fileURLToPath(new URL("../fixtures/dictionary", import.meta.url));
const loc = (en: string, fr: string): Localized => ({ en, fr });

const series: Record<string, Series> = {
	NVDA: buildSeries(NVDA, 0.018, 7, 48_000_000, {
		"2023-05-25": 3.4,
		"2023-05-30": 2.1,
		"2023-08-24": 2.2,
		"2023-10-17": 1.8,
		"2023-11-22": 1.9,
	}),
	AAPL: buildSeries(AAPL, 0.009, 13, 70_000_000, {
		"2023-02-03": 2.4,
		"2023-05-05": 1.9,
		"2023-06-05": 1.6,
		"2023-08-04": 2.1,
		"2023-09-06": 2.0,
		"2023-09-07": 2.2,
		"2023-09-12": 1.5,
		"2023-11-03": 1.4,
	}),
	ASML: buildSeries(ASML, 0.014, 23, 1_200_000, {
		"2023-01-25": 1.9,
		"2023-03-08": 1.4,
		"2023-04-19": 1.8,
		"2023-07-19": 2.3,
		"2023-10-17": 2.0,
		"2023-10-18": 2.1,
	}),
};

const BETA: Record<string, number> = { NVDA: 1.7, AAPL: 1.1, ASML: 1.4 };

const at = (s: Series, date: string) => {
	const i = s.dates.findIndex((d) => d >= date);
	if (i < 0) throw new Error(`No session on or after ${date}`);
	return i;
};

const window = (s: Series, from: number, to: number) => {
	const last = Math.min(to, s.dates.length - 1);
	const ret = (s.close[last] ?? 0) / (s.close[from] ?? 1) - 1;
	const bench = (s.bench[last] ?? 0) / (s.bench[from] ?? 1) - 1;
	return { ret, bench };
};

const round = (n: number, d = 4) => Math.round(n * 10 ** d) / 10 ** d;

const residualSigma = (s: Series, ticker: string) => {
	const beta = BETA[ticker] ?? 1;
	const ar: number[] = [];
	for (let i = 1; i < s.dates.length; i++) {
		const r = window(s, i - 1, i);
		ar.push(r.ret - beta * r.bench);
	}
	const mean = ar.reduce((a, b) => a + b, 0) / ar.length;
	return Math.sqrt(
		ar.reduce((a, b) => a + (b - mean) ** 2, 0) / (ar.length - 1),
	);
};

const reactionFor = (ticker: string, session: string): Reaction => {
	const s = series[ticker];
	if (!s) throw new Error(`No prices for ${ticker}`);
	const beta = BETA[ticker] ?? 1;
	const i = at(s, session);
	const h = (n: number) => window(s, i - 1, i + n - 1);
	const ab = (n: number) => {
		const w = h(n);
		return w.ret - beta * w.bench;
	};
	const avgVol =
		s.volume.slice(Math.max(0, i - 20), i).reduce((a, b) => a + b, 0) / 20;
	return {
		sessionDate: s.dates[i] ?? session,
		ret: { d1: round(h(1).ret), d5: round(h(5).ret), d20: round(h(20).ret) },
		abnormal: { d1: round(ab(1)), d5: round(ab(5)), d20: round(ab(20)) },
		car: round(ab(6)),
		zScore: round(ab(1) / residualSigma(s, ticker), 1),
		volumeRatio: round((s.volume[i] ?? 0) / avgVol, 1),
		benchmark: "SPY",
	};
};

const toEvent = (spec: EventSpec, ticker: string): Event => {
	const { session, ...rest } = spec;
	return {
		...rest,
		expectations: spec.expectations ?? [],
		confounded: spec.confounded ?? false,
		confoundedBy: spec.confoundedBy ?? [],
		...(session && { reaction: reactionFor(ticker, session) }),
	};
};

const toPrediction = (spec: PredictionSpec): Prediction => {
	const { baselineHitRate, verdict, ...rest } = spec;
	if (verdict) return { ...rest, verdict };
	const s = series[spec.ticker];
	if (!s) throw new Error(`No prices for ${spec.ticker}`);
	const start = at(s, spec.source.publishedAt.slice(0, 10)) - 1;
	const end = start + spec.horizonDays;
	if (end >= s.dates.length) return { ...rest, verdict: "pending" };
	const w = window(s, start, end);
	const abnormal = w.ret - (BETA[spec.ticker] ?? 1) * w.bench;
	const actual = s.close[end] ?? 0;
	const dirRight = spec.direction === "up" ? w.ret > 0 : w.ret < 0;
	const path = s.close.slice(start, end + 1);
	const target = spec.target?.value;
	const reached =
		target === undefined ||
		(spec.direction === "up"
			? Math.max(...path) >= target * 0.95
			: Math.min(...path) <= target * 1.05);
	return {
		...rest,
		outcome: {
			measuredAt: s.dates[end] ?? "",
			actual,
			changePct: round(w.ret),
			abnormalPct: round(abnormal),
			baselineHitRate,
		},
		verdict: dirRight ? (reached ? "right" : "partly") : "wrong",
	};
};

const trend = (
	ticker: string,
	n: number,
	start: string,
	end: string,
	drivers: string[],
	reason: Localized,
): Trend => {
	const s = series[ticker];
	if (!s) throw new Error(`No prices for ${ticker}`);
	const i = at(s, start);
	const j = at(s, end);
	const path = s.close.slice(i, j + 1);
	const change = (s.close[j] ?? 0) / (s.close[i] ?? 1) - 1;
	let peak = path[0] ?? 0;
	let dd = 0;
	for (const c of path) {
		peak = Math.max(peak, c);
		dd = Math.min(dd, c / peak - 1);
	}
	return {
		id: `tr_${ticker.toLowerCase()}_${n}`,
		ticker,
		start: s.dates[i] ?? start,
		end: s.dates[j] ?? end,
		direction: change >= 0 ? "up" : "down",
		changePct: round(change),
		maxDrawdownPct: round(dd),
		drivers,
		reason,
	};
};

const TRENDS: Trend[] = [
	trend(
		"NVDA",
		1,
		"2023-01-03",
		"2023-08-31",
		["ev_nvda_20230524_guid", "ev_nvda_20230529_computex"],
		loc(
			"Generative-AI demand for data-centre GPUs: the May guidance reset every estimate.",
			"La demande de GPU pour l’IA générative : la prévision de mai a remis à zéro toutes les estimations.",
		),
	),
	trend(
		"NVDA",
		2,
		"2023-09-01",
		"2023-10-26",
		["ev_2023_1017_export_curbs"],
		loc(
			"Higher long-term rates and new US export curbs on China.",
			"Hausse des taux longs et nouvelles restrictions américaines vers la Chine.",
		),
	),
	trend(
		"NVDA",
		3,
		"2023-10-27",
		"2023-12-29",
		["ev_nvda_20231121_earn"],
		loc(
			"Year-end rally as rate-cut hopes return.",
			"Rallye de fin d’année avec le retour des espoirs de baisse des taux.",
		),
	),
	trend(
		"AAPL",
		1,
		"2023-01-03",
		"2023-07-31",
		["ev_aapl_20230202_earn", "ev_aapl_20230504_earn"],
		loc(
			"iPhone supply recovered and buybacks carried a re-rating to a $3T market cap.",
			"Le retour de l’offre d’iPhone et les rachats d’actions ont porté la capitalisation à 3 000 Md$.",
		),
	),
	trend(
		"AAPL",
		2,
		"2023-08-01",
		"2023-10-26",
		["ev_aapl_20230803_earn", "ev_aapl_20230906_china"],
		loc(
			"Falling sales and the China iPhone ban reports.",
			"Ventes en baisse et informations sur l’interdiction de l’iPhone en Chine.",
		),
	),
	trend(
		"AAPL",
		3,
		"2023-10-27",
		"2023-12-14",
		["ev_aapl_20231102_earn"],
		loc(
			"Market-wide rally on lower rates.",
			"Rallye général porté par la baisse des taux.",
		),
	),
	trend(
		"ASML",
		1,
		"2023-01-03",
		"2023-07-18",
		["ev_asml_20230125_earn"],
		loc(
			"Record backlog and the AI capex wave.",
			"Carnet de commandes record et vague d’investissements dans l’IA.",
		),
	),
	trend(
		"ASML",
		2,
		"2023-07-19",
		"2023-10-31",
		[
			"ev_asml_20230719_earn",
			"ev_2023_1017_export_curbs",
			"ev_asml_20231018_earn",
		],
		loc(
			"A flat 2024 and export controls on China.",
			"Une année 2024 stable et les contrôles à l’exportation vers la Chine.",
		),
	),
	trend(
		"ASML",
		3,
		"2023-11-01",
		"2023-12-29",
		[],
		loc(
			"Year-end rally as rate-cut hopes return.",
			"Rallye de fin d’année avec le retour des espoirs de baisse des taux.",
		),
	),
];

const STOCKS: Stock[] = [
	{
		ticker: "AAPL",
		fmpSymbol: "AAPL",
		name: "Apple Inc.",
		exchange: "NASDAQ",
		currency: "USD",
		timezone: "America/New_York",
		benchmark: "SPY",
		sectorBenchmark: "XLK",
		groups: [],
		lastAnalyzedAt: "2024-01-16T09:12:00+00:00",
		analyzedFrom: "2023-01-01",
	},
	{
		ticker: "NVDA",
		fmpSymbol: "NVDA",
		name: "NVIDIA Corporation",
		exchange: "NASDAQ",
		currency: "USD",
		timezone: "America/New_York",
		benchmark: "SPY",
		sectorBenchmark: "SOXX",
		groups: [],
		lastAnalyzedAt: "2024-01-15T09:04:00+00:00",
		analyzedFrom: "2023-01-01",
	},
	{
		ticker: "ASML",
		fmpSymbol: "ASML",
		name: "ASML Holding N.V.",
		exchange: "NASDAQ",
		currency: "USD",
		timezone: "America/New_York",
		benchmark: "SPY",
		sectorBenchmark: "SOXX",
		groups: [],
		lastAnalyzedAt: "2024-01-17T09:20:00+00:00",
		analyzedFrom: "2023-01-01",
	},
];

// The comparison methods need ~1 year of history before 2023 (market model, MA200): a seeded
// random walk is prepended that ends on the first real close. It is never written as prices.
const withHistory = (
	s: Series,
	seed: number,
): { stock: PriceBar[]; market: PriceBar[] } => {
	let a = seed;
	const rand = () => {
		a = (a * 1103515245 + 12345) % 2147483648;
		return a / 2147483648 - 0.5;
	};
	const pre: string[] = [];
	for (let ms = Date.UTC(2023, 0, 2); pre.length < 300; ms -= 86_400_000) {
		const d = new Date(ms);
		if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6)
			pre.unshift(d.toISOString().slice(0, 10));
	}
	const walk = (first: number, sigma: number) => {
		const out = [first];
		for (let i = 0; i < pre.length; i++)
			out.unshift((out[0] as number) / (1 + sigma * rand() * 3.4));
		return out;
	};
	const ps = walk(s.close[0] as number, 0.02);
	const pm = walk(s.bench[0] as number, 0.01);
	const bars = (
		dates: string[],
		closes: number[],
		vols: number[],
	): PriceBar[] =>
		dates.map((date, i) => {
			const c = closes[i] as number;
			const prev = closes[i - 1] ?? c;
			const move = c / prev - 1;
			// big days open with a gap, like news released outside the session
			const open = Math.abs(move) > 0.03 ? prev * (1 + 0.7 * move) : prev;
			return {
				date,
				open,
				high: Math.max(open, c) * 1.004,
				low: Math.min(open, c) * 0.996,
				close: c,
				adjClose: c,
				volume: vols[i] ?? vols[0] ?? 1,
			};
		});
	const vol = s.volume[0] ?? 1;
	return {
		stock: bars(
			[...pre, ...s.dates],
			[...ps.slice(0, -1), ...s.close],
			[...pre.map(() => vol), ...s.volume],
		),
		market: bars(
			[...pre, ...s.dates],
			[...pm.slice(0, -1), ...s.bench],
			[
				...pre.map(() => 1e8),
				...s.dates.map((_, i) => 1e8 * (1 + 0.3 * Math.sin(i))),
			],
		),
	};
};

const main = async () => {
	await rm(root, { recursive: true, force: true });
	const store = createFsStore(root);

	for (const stock of STOCKS) await store.upsertStock(stock);

	const byTicker: Record<string, EventSpec[]> = {
		NVDA: NVDA_EVENTS,
		AAPL: AAPL_EVENTS,
		ASML: ASML_EVENTS,
	};
	for (const [ticker, specs] of Object.entries(byTicker)) {
		await store.upsertEvents(
			ticker,
			specs.map((s) => toEvent(s, ticker)),
		);
	}
	// A multi-ticker event is stored under each ticker with that ticker's own reaction.
	for (const spec of NVDA_EVENTS.filter((e) => e.tickers.length > 1)) {
		for (const ticker of spec.tickers.slice(1))
			await store.upsertEvents(ticker, [toEvent(spec, ticker)]);
	}

	for (const ticker of Object.keys(series)) {
		await store.upsertPredictions(
			ticker,
			PREDICTIONS.filter((p) => p.ticker === ticker).map(toPrediction),
		);
		await store.replaceTrends(
			ticker,
			TRENDS.filter((t) => t.ticker === ticker),
		);
		const s = series[ticker];
		if (s) await store.writePrices(toPricesFile(ticker, s));
	}

	await store.upsertGroup({
		id: "semis",
		name: loc("Semiconductors", "Semi-conducteurs"),
		members: ["NVDA", "ASML"],
	});
	await store.setSharedTrends("semis", [
		{
			trendIds: ["tr_nvda_1", "tr_asml_1"],
			start: "2023-01-03",
			end: "2023-07-18",
			direction: "up",
			commonReason: loc(
				"The generative-AI capex cycle lifts the whole chip supply chain, from GPUs to lithography.",
				"Le cycle d’investissement dans l’IA générative porte toute la chaîne des semi-conducteurs, des GPU à la lithographie.",
			),
			eventIds: ["ev_nvda_20230524_guid", "ev_asml_20230125_earn"],
		},
		{
			trendIds: ["tr_nvda_2", "tr_asml_2"],
			start: "2023-09-01",
			end: "2023-10-26",
			direction: "down",
			commonReason: loc(
				"Higher long-term rates and new US export curbs on China hit both names the same day.",
				"La hausse des taux longs et les nouvelles restrictions américaines vers la Chine touchent les deux titres le même jour.",
			),
			eventIds: ["ev_2023_1017_export_curbs"],
		},
		{
			trendIds: ["tr_nvda_3", "tr_asml_3"],
			start: "2023-11-01",
			end: "2023-12-29",
			direction: "up",
			commonReason: loc(
				"Year-end rally as rate-cut hopes return.",
				"Rallye de fin d’année avec le retour des espoirs de baisse des taux.",
			),
			eventIds: [],
		},
	]);
	await store.upsertGroup({
		id: "mega-tech",
		name: loc("US mega-cap tech", "Géants de la tech US"),
		members: ["AAPL", "NVDA"],
	});
	await store.setSharedTrends("mega-tech", [
		{
			trendIds: ["tr_aapl_1", "tr_nvda_1"],
			start: "2023-01-03",
			end: "2023-07-31",
			direction: "up",
			commonReason: loc(
				"Falling inflation and the AI narrative pulled money back into the largest tech names.",
				"Le reflux de l’inflation et le récit de l’IA ont ramené les capitaux vers les plus grandes valeurs tech.",
			),
			eventIds: ["ev_nvda_20230524_guid", "ev_aapl_20230504_earn"],
		},
	]);

	const run = (
		ticker: string,
		day: string,
		extra: Partial<Parameters<typeof store.appendRun>[0]> = {},
	) =>
		store.appendRun({
			ticker,
			at: `${day}T09:00:00+00:00`,
			from: "2023-01-01",
			to: "2023-12-31",
			moves: 0,
			events: { added: 0, updated: 0 },
			predictions: { added: 0, updated: 0, scored: 0 },
			llmCalls: 0,
			llmCacheHits: 0,
			fmpCalls: 0,
			warnings: [],
			...extra,
		});
	await run("NVDA", "2024-01-15", {
		moves: 9,
		events: { added: 7, updated: 0 },
		predictions: { added: 7, updated: 0, scored: 5 },
		llmCalls: 18,
		fmpCalls: 41,
		warnings: ["2 articles behind a paywall: used the FMP snippet only"],
	});
	await run("AAPL", "2024-01-16", {
		moves: 11,
		events: { added: 8, updated: 0 },
		predictions: { added: 5, updated: 0, scored: 5 },
		llmCalls: 21,
		llmCacheHits: 2,
		fmpCalls: 38,
	});
	await run("ASML", "2024-01-17", {
		moves: 8,
		events: { added: 7, updated: 0 },
		predictions: { added: 3, updated: 0, scored: 3 },
		llmCalls: 15,
		fmpCalls: 33,
		warnings: [
			"ev_asml_20231018_earn overlaps ev_2023_1017_export_curbs: marked as confounded",
			"3 Dutch-language articles read from GDELT snippets only",
		],
	});

	const nvda = series.NVDA as Series;
	const market = withHistory(nvda, 99).market;
	const inputs = [];
	for (const stock of STOCKS) {
		const s = series[stock.ticker];
		if (!s) continue;
		const events = await store.events(stock.ticker);
		inputs.push({
			stock,
			bars: withHistory(s, stock.ticker.length * 7).stock,
			events,
			predictions: await store.predictions(stock.ticker),
			earnings: events
				.filter((e) => e.category === "earnings" && e.reaction)
				.map((e) => ({
					session: e.reaction?.sessionDate as string,
					source: "event" as const,
				})),
			grades: Array.from({ length: 12 }, (_, m) => ({
				date: `2023-${String(m + 1).padStart(2, "0")}-01`,
				strongBuy: 10 + ((m * 3 + stock.ticker.length) % 7),
				buy: 20 + (m % 4),
				hold: 8 - (m % 3),
				sell: 1 + (m % 2),
				strongSell: 0,
			})),
		});
	}
	const out = runMethods({
		stocks: inputs,
		market,
		benchmark: "SPY",
		asOf: "2023-12-29",
		generatedAt: "2024-01-17T08:00:00Z",
		notes: { ASML: ["earnings dates from dictionary events only (fixture)"] },
	});
	for (const f of out.files) await store.writeSignals(f);
	await store.writeMethods(out.summary);

	const index = await store.index();
	console.log(
		`Wrote ${root}: ${index.stocks.length} stocks, ${index.groups.length} groups`,
	);
};

await main();
