import { sha1 } from "@toolbox/b-analysis-core";
import type { FmpClient, FmpEconEvent } from "@toolbox/b-analysis-fmp";
import pLimit from "p-limit";
import { type BodyFetcher, createBodyFetcher } from "./body";
import { clipWindows, inWindows, localDate, yearBefore } from "./dates";
import { dedupe } from "./dedupe";
import { createNet, errorMessage } from "./net";
import { qualityReport } from "./quality";
import {
	createFmpArticleSource,
	createFmpNewsSource,
	createFmpPressSource,
} from "./sources/fmp";
import { createGdeltSource } from "./sources/gdelt";
import { createSecSource } from "./sources/sec";
import { looksTruncated, wordCount } from "./text";
import type {
	Article,
	ArticleBodyMode,
	BodySource,
	BodyStatus,
	Bundle,
	CollectDeps,
	DateWindow,
	MacroDate,
	NewsSource,
	RawArticle,
	StockRef,
} from "./types";

const DEFAULT_MIN_FMP_WORDS = 150;
const DEFAULT_MAX_BODY_FETCHES = 150;
const BODY_CONCURRENCY = 8;

const MACRO_COUNTRIES: Record<string, string[]> = {
	USD: ["US"],
	EUR: ["EU", "EMU"],
};

type BodyChoice = {
	body?: string;
	bodyStatus: BodyStatus;
	bodySource: BodySource;
};

export const articleId = (url: string): string =>
	`ar_${sha1(url).slice(0, 12)}`;

export const highImpactMacro = (
	rows: FmpEconEvent[],
	currency: string,
): MacroDate[] => {
	const countries = new Set(MACRO_COUNTRIES[currency] ?? ["US"]);
	const seen = new Set<string>();
	return rows
		.filter(
			(r) =>
				r.impact?.toLowerCase() === "high" && countries.has(r.country ?? ""),
		)
		.map((r) => ({
			date: r.date.slice(0, 10),
			label: `${r.country ?? ""} ${r.event}`.trim(),
		}))
		.filter((m) => {
			const key = `${m.date}|${m.label}`;
			if (seen.has(key)) return false;
			seen.add(key);
			return true;
		});
};

type BodyPlan = {
	mode: ArticleBodyMode;
	minFmpWords: number;
	windows?: DateWindow[];
	timezone: string;
	fetchBody: BodyFetcher;
	budget: { left: number; warned: boolean };
	warn: (m: string) => void;
};

const chooseBody = async (
	a: RawArticle,
	plan: BodyPlan,
): Promise<BodyChoice> => {
	if (a.kind === "sec_filing")
		return a.text
			? { body: a.text, bodyStatus: "ok", bodySource: "filing" }
			: skipped();
	const fmpText = a.kind === "gdelt" ? undefined : a.text;
	const fromFmp = (): BodyChoice =>
		fmpText
			? { body: fmpText, bodyStatus: "ok", bodySource: "fmp" }
			: skipped();
	if (a.kind === "fmp_article" || plan.mode === "fmp-only" || !plan.windows)
		return fromFmp();
	const good =
		fmpText !== undefined &&
		wordCount(fmpText) >= plan.minFmpWords &&
		!looksTruncated(fmpText);
	const relevant = inWindows(
		localDate(a.publishedAt, plan.timezone),
		plan.windows,
	);
	if (!relevant || (plan.mode === "auto" && good)) return fromFmp();
	if (plan.budget.left <= 0) {
		if (!plan.budget.warned)
			plan.warn("publisher pages: fetch cap reached, the rest keep snippets");
		plan.budget.warned = true;
		return fromFmp();
	}
	const res = await plan.fetchBody(a.url);
	if (!res.fromCache) plan.budget.left--;
	if (res.status === "ok" && res.text)
		return { body: res.text, bodyStatus: "ok", bodySource: "publisher" };
	return fmpText
		? { body: fmpText, bodyStatus: res.status, bodySource: "fmp" }
		: { bodyStatus: res.status, bodySource: "snippet" };
};

const skipped = (): BodyChoice => ({
	bodyStatus: "skipped",
	bodySource: "snippet",
});

const toArticle = (
	main: RawArticle,
	duplicates: RawArticle[],
	body: BodyChoice,
): Article => {
	const a: Article = {
		id: articleId(main.url),
		url: main.url,
		title: main.title,
		publisher: main.publisher,
		publishedAt: main.publishedAt,
		kind: main.kind,
		snippet: main.snippet ?? main.title,
		duplicates: duplicates.map((d) => d.url),
		...body,
	};
	if (main.language) a.language = main.language;
	if (main.form) a.form = main.form;
	if (main.items) a.items = main.items;
	if (main.categoryHint) a.categoryHint = main.categoryHint;
	return a;
};

const gatherNews = async (
	stock: StockRef,
	range: DateWindow,
	sources: NewsSource[],
	warn: (m: string) => void,
): Promise<RawArticle[]> => {
	const all: RawArticle[] = [];
	for (const s of sources) {
		try {
			if (!(await s.available(stock))) {
				if (s.unavailableReason) warn(s.unavailableReason);
				continue;
			}
			all.push(...(await s.list(stock, range.from, range.to)));
			if (s.unavailableReason) warn(s.unavailableReason);
		} catch (e) {
			warn(`${s.id}: ${errorMessage(e)}`);
		}
	}
	return all;
};

export const defaultSources = (
	fmp: FmpClient,
	opts: Parameters<typeof createSecSource>[0] & { windows?: DateWindow[] },
): NewsSource[] => [
	createSecSource(opts),
	createGdeltSource(opts),
	createFmpArticleSource(fmp),
	createFmpNewsSource(fmp),
	createFmpPressSource(fmp),
];

export const collect = async (
	stock: StockRef,
	range: DateWindow,
	deps: CollectDeps,
): Promise<Bundle> => {
	const net = createNet(deps);
	const { fmp } = deps;
	const warnings: string[] = [];
	const warn = (m: string) => {
		if (!warnings.includes(m)) warnings.push(m);
	};
	const attempt = async <T>(
		label: string,
		fn: () => Promise<T>,
		fallback: T,
	): Promise<T> => {
		try {
			return await fn();
		} catch (e) {
			warn(`${label}: ${errorMessage(e)}`);
			return fallback;
		}
	};
	const windows = deps.windows
		? clipWindows(deps.windows, range.from, range.to)
		: undefined;
	const priceFrom = yearBefore(range.from);
	const prices = (symbol: string) =>
		attempt(
			`prices ${symbol}`,
			() => fmp.dailyPrices(symbol, priceFrom, range.to),
			[],
		);

	const [
		stockBars,
		market,
		sector,
		splits,
		earnings,
		estimates,
		priceTargets,
		grades,
		econ,
	] = await Promise.all([
		prices(stock.fmpSymbol),
		prices(stock.benchmark),
		stock.sectorBenchmark
			? prices(stock.sectorBenchmark)
			: Promise.resolve(undefined),
		attempt("splits", () => fmp.splits(stock.fmpSymbol), []),
		attempt("earnings", () => fmp.earnings(stock.fmpSymbol), []),
		attempt(
			"analyst-estimates",
			() => fmp.analystEstimates(stock.fmpSymbol, "annual"),
			[],
		),
		attempt(
			"price-target-news",
			() => fmp.priceTargetNews(stock.fmpSymbol),
			[],
		),
		attempt(
			"grades-historical",
			() => fmp.gradesHistorical(stock.fmpSymbol),
			[],
		),
		attempt(
			"economic-calendar",
			() => fmp.economicCalendar(range.from, range.to),
			[],
		),
	]);

	const sources = defaultSources(fmp, {
		net,
		userAgent: deps.secUserAgent,
		windows,
		warn,
	});
	const raw = await gatherNews(stock, range, sources, warn);
	const plan: BodyPlan = {
		mode: deps.articleBody ?? "auto",
		minFmpWords: deps.minFmpWords ?? DEFAULT_MIN_FMP_WORDS,
		windows,
		timezone: stock.timezone,
		fetchBody: createBodyFetcher(net),
		budget: {
			left: deps.maxBodyFetches ?? DEFAULT_MAX_BODY_FETCHES,
			warned: false,
		},
		warn,
	};
	const limit = pLimit(BODY_CONCURRENCY);
	const news = (
		await Promise.all(
			dedupe(raw).map((g) =>
				limit(async () =>
					toArticle(g.main, g.duplicates, await chooseBody(g.main, plan)),
				),
			),
		)
	).sort((a, b) => a.publishedAt.localeCompare(b.publishedAt));

	const partial: Omit<Bundle, "quality"> = {
		stock,
		range,
		prices: stockBars,
		market,
		...(sector ? { sector } : {}),
		splits,
		news,
		earnings,
		estimates,
		priceTargets,
		grades,
		macro: highImpactMacro(econ, stock.currency),
		warnings,
		needsWindows: windows === undefined,
	};
	return { ...partial, quality: qualityReport(partial, net.now()) };
};
