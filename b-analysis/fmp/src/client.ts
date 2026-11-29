import type { PriceBar } from "@toolbox/b-analysis-core";
import { type FmpCrawlResult, createArticles } from "./articles";
import { type FmpBudget, createBudget } from "./budget";
import { type Params, createCache } from "./cache";
import { assertIsoDate } from "./dates";
import { FmpPlanError, FmpSchemaError } from "./errors";
import { createHttp } from "./http";
import {
	FmpAdjustedBarSchema,
	type FmpArticle,
	type FmpEarning,
	FmpEarningSchema,
	type FmpEconEvent,
	FmpEconEventSchema,
	type FmpEstimate,
	FmpEstimateSchema,
	FmpFullBarSchema,
	type FmpGrade,
	FmpGradeSchema,
	type FmpNews,
	FmpNewsSchema,
	type FmpPriceTarget,
	FmpPriceTargetSchema,
	type FmpProfile,
	FmpProfileSchema,
	type FmpSplit,
	FmpSplitSchema,
	parseRows,
} from "./schemas";
import {
	STATIC_TTL,
	type SpanFetch,
	type StoreContext,
	cachedGet,
	rangedGet,
} from "./store";

export type FmpClientOptions = {
	apiKey?: string;
	cacheDir: string;
	offline?: boolean;
	maxPerMinute?: number;
	dailyLimit?: number;
	articlesPageSize?: number;
	articlesMaxPagesPerRun?: number;
	fetch?: typeof fetch;
	now?: () => Date;
	sleep?: (ms: number) => Promise<void>;
};

export interface FmpClient {
	profile(symbol: string): Promise<FmpProfile>;
	dailyPrices(symbol: string, from: string, to: string): Promise<PriceBar[]>;
	splits(symbol: string): Promise<FmpSplit[]>;
	stockNews(symbol: string, from: string, to: string): Promise<FmpNews[]>;
	pressReleases(symbol: string, from: string, to: string): Promise<FmpNews[]>;
	fmpArticles(symbol: string, from: string, to: string): Promise<FmpArticle[]>;
	crawlFmpArticles(until: string): Promise<FmpCrawlResult>;
	earnings(symbol: string): Promise<FmpEarning[]>;
	analystEstimates(
		symbol: string,
		period: "annual" | "quarter",
	): Promise<FmpEstimate[]>;
	priceTargetNews(symbol: string): Promise<FmpPriceTarget[]>;
	gradesHistorical(symbol: string): Promise<FmpGrade[]>;
	economicCalendar(from: string, to: string): Promise<FmpEconEvent[]>;
	budget(): Promise<FmpBudget>;
}

const NEWS_PAGE_SIZE = 250;
const NEWS_MAX_PAGES = 100;
const EARNINGS_LIMIT = 1000;
// The free plan rejects earnings limit > 5 with "Premium Query Parameter".
const FREE_EARNINGS_LIMIT = 5;

const byDateAsc = <T extends { date: string }>(rows: T[]): T[] =>
	[...rows].sort((a, b) => a.date.localeCompare(b.date));

const dedupeByDate = (bars: PriceBar[]): PriceBar[] => {
	const seen = new Map<string, PriceBar>();
	for (const b of bars) seen.set(b.date, b);
	return byDateAsc([...seen.values()]);
};

export const createFmpClient = (opts: FmpClientOptions): FmpClient => {
	const now = opts.now ?? (() => new Date());
	const sleep =
		opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
	const cache = createCache(`${opts.cacheDir.replace(/\/$/, "")}/fmp`);
	const budget = createBudget(cache.root, opts.dailyLimit ?? 250, now);
	const http = createHttp({
		apiKey: opts.apiKey,
		maxPerMinute: opts.maxPerMinute ?? 300,
		fetch: opts.fetch ?? globalThis.fetch,
		sleep,
		budget,
	});
	const ctx: StoreContext = {
		cache,
		http,
		now,
		offline: opts.offline ?? false,
	};
	const articles = createArticles(
		ctx,
		opts.articlesPageSize ?? 50,
		opts.articlesMaxPagesPerRun ?? 40,
	);

	const staticGet = <T>(
		endpoint: string,
		symbol: string,
		params: Params,
		parse: (d: unknown) => T,
	) =>
		cachedGet(ctx, {
			endpoint,
			symbol,
			params: { symbol, ...params },
			ttl: STATIC_TTL,
			parse,
		});

	const singleSpan =
		(endpoint: string, params: Params, symbol?: string): SpanFetch =>
		async (from, to) => {
			const p = { ...params, from, to };
			const res = await http.get(endpoint, p, symbol);
			return {
				url: res.url,
				params: p,
				rows: Array.isArray(res.data) ? res.data : [res.data],
			};
		};

	const pagedSpan =
		(endpoint: string, symbol: string): SpanFetch =>
		async (from, to) => {
			const rows: unknown[] = [];
			let url = "";
			for (let page = 0; page < NEWS_MAX_PAGES; page++) {
				const p = { symbols: symbol, from, to, page, limit: NEWS_PAGE_SIZE };
				const res = await http.get(endpoint, p, symbol);
				url ||= res.url;
				const batch = Array.isArray(res.data) ? res.data : [res.data];
				rows.push(...batch);
				if (batch.length < NEWS_PAGE_SIZE) break;
			}
			return { url, params: { symbols: symbol, from, to }, rows };
		};

	const news =
		(endpoint: string) => async (symbol: string, from: string, to: string) => {
			assertIsoDate(from, "from");
			assertIsoDate(to, "to");
			const rows = await rangedGet(ctx, {
				endpoint,
				symbol,
				from,
				to,
				fetchSpan: pagedSpan(endpoint, symbol),
				parse: (d) => parseRows(endpoint, FmpNewsSchema, d),
				dateOf: (r) => r.publishedDate,
			});
			const unique = new Map(rows.map((r) => [r.url, r]));
			return [...unique.values()].sort((a, b) =>
				a.publishedDate.localeCompare(b.publishedDate),
			);
		};

	const dailyPrices = async (
		symbol: string,
		from: string,
		to: string,
	): Promise<PriceBar[]> => {
		assertIsoDate(from, "from");
		assertIsoDate(to, "to");
		// Indices are not on the dividend-adjusted endpoint; they have no dividends anyway.
		if (symbol.startsWith("^")) {
			const endpoint = "historical-price-eod/full";
			const rows = await rangedGet(ctx, {
				endpoint,
				symbol,
				from,
				to,
				fetchSpan: singleSpan(endpoint, { symbol }, symbol),
				parse: (d) => parseRows(endpoint, FmpFullBarSchema, d),
				dateOf: (r) => r.date,
			});
			return dedupeByDate(
				rows.map((r) => ({
					date: r.date.slice(0, 10),
					open: r.open,
					high: r.high,
					low: r.low,
					close: r.close,
					adjClose: r.close,
					volume: r.volume,
				})),
			);
		}
		const endpoint = "historical-price-eod/dividend-adjusted";
		const rows = await rangedGet(ctx, {
			endpoint,
			symbol,
			from,
			to,
			fetchSpan: singleSpan(endpoint, { symbol }, symbol),
			parse: (d) => parseRows(endpoint, FmpAdjustedBarSchema, d),
			dateOf: (r) => r.date,
		});
		return dedupeByDate(
			rows.map((r) => ({
				date: r.date.slice(0, 10),
				open: r.adjOpen,
				high: r.adjHigh,
				low: r.adjLow,
				close: r.adjClose,
				adjClose: r.adjClose,
				volume: r.volume,
			})),
		);
	};

	const earnings = async (symbol: string): Promise<FmpEarning[]> => {
		const parse = (d: unknown) =>
			byDateAsc(parseRows("earnings", FmpEarningSchema, d));
		try {
			return await staticGet(
				"earnings",
				symbol,
				{ limit: EARNINGS_LIMIT },
				parse,
			);
		} catch (e) {
			if (!(e instanceof FmpPlanError)) throw e;
			return staticGet(
				"earnings",
				symbol,
				{ limit: FREE_EARNINGS_LIMIT },
				parse,
			);
		}
	};

	return {
		profile: (symbol) =>
			staticGet("profile", symbol, {}, (d) => {
				const [first] = parseRows("profile", FmpProfileSchema, d);
				if (!first)
					throw new FmpSchemaError("profile", `no profile for ${symbol}`);
				return first;
			}),
		dailyPrices,
		splits: (symbol) =>
			staticGet("splits", symbol, {}, (d) =>
				byDateAsc(parseRows("splits", FmpSplitSchema, d)),
			),
		stockNews: news("news/stock"),
		pressReleases: news("news/press-releases"),
		fmpArticles: (symbol, from, to) => {
			assertIsoDate(from, "from");
			assertIsoDate(to, "to");
			return articles.forSymbol(symbol, from, to);
		},
		crawlFmpArticles: (until) => {
			assertIsoDate(until, "until");
			return articles.crawl(until);
		},
		earnings,
		analystEstimates: (symbol, period) =>
			staticGet("analyst-estimates", symbol, { period }, (d) =>
				byDateAsc(parseRows("analyst-estimates", FmpEstimateSchema, d)),
			),
		priceTargetNews: (symbol) =>
			staticGet("price-target-news", symbol, { limit: 1000 }, (d) =>
				parseRows("price-target-news", FmpPriceTargetSchema, d).sort((a, b) =>
					a.publishedDate.localeCompare(b.publishedDate),
				),
			),
		gradesHistorical: (symbol) =>
			staticGet("grades-historical", symbol, {}, (d) =>
				byDateAsc(parseRows("grades-historical", FmpGradeSchema, d)),
			),
		economicCalendar: async (from, to) => {
			assertIsoDate(from, "from");
			assertIsoDate(to, "to");
			const endpoint = "economic-calendar";
			const rows = await rangedGet(ctx, {
				endpoint,
				from,
				to,
				fetchSpan: singleSpan(endpoint, {}),
				parse: (d) => parseRows(endpoint, FmpEconEventSchema, d),
				dateOf: (r) => r.date,
			});
			return byDateAsc(rows);
		},
		budget: () => budget.get(),
	};
};
