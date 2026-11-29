import { createFmpClient } from "@toolbox/b-analysis-fmp";
import { describe, expect, it } from "vitest";
import {
	NVDA,
	SEC_UA,
	fakeClock,
	fakeFetch,
	fixture,
	fixtureJson,
	tempDir,
} from "./__fixtures__/fake";
import { collect } from "./collect";
import type { CollectDeps } from "./types";

const NVDA_FOLDER = "/Archives/edgar/data/1045810/000104581025000228";
const RANGE = { from: "2025-11-01", to: "2025-11-30" };
const WINDOWS = [{ from: "2025-11-12", to: "2025-11-21" }];

const syntheticBars = (symbol: string, from: string, to: string) => {
	const rows: Record<string, unknown>[] = [];
	const end = Date.parse(`${to}T00:00:00Z`);
	let price = symbol === "SPY" ? 400 : 100;
	for (let t = Date.parse(`${from}T00:00:00Z`); t <= end; t += 86_400_000) {
		if ([0, 6].includes(new Date(t).getUTCDay())) continue;
		price *= 1.001;
		const date = new Date(t).toISOString().slice(0, 10);
		rows.push({
			symbol,
			date,
			adjOpen: price,
			adjHigh: price,
			adjLow: price,
			adjClose: price,
			volume: 1e6,
		});
	}
	return rows.reverse();
};

const route = (url: URL) => {
	const restricted = {
		status: 402,
		body: fixture("402-restricted-endpoint.txt"),
	};
	if (url.host === "financialmodelingprep.com") {
		const ep = url.pathname.replace("/stable/", "");
		const q = (k: string) => url.searchParams.get(k) ?? "";
		if (ep === "historical-price-eod/dividend-adjusted")
			return { body: syntheticBars(q("symbol"), q("from"), q("to")) };
		if (ep === "splits") return { body: fixtureJson("splits-NVDA.json") };
		if (ep === "earnings") return { body: fixtureJson("earnings-NVDA.json") };
		if (ep === "grades-historical")
			return { body: fixtureJson("grades-historical-NVDA.json") };
		if (ep === "analyst-estimates")
			return { body: fixtureJson("analyst-estimates-NVDA-annual.json") };
		if (ep === "fmp-articles")
			return {
				body: q("page") === "0" ? fixtureJson("fmp-articles-old.json") : [],
			};
		return restricted;
	}
	if (url.host === "data.sec.gov")
		return { body: fixtureJson("sec-submissions-NVDA.json") };
	if (url.host === "www.sec.gov") {
		if (url.pathname === `${NVDA_FOLDER}/nvda-20251119.htm`)
			return { body: fixture("sec-8k-cover.synthetic.htm") };
		if (url.pathname === `${NVDA_FOLDER}/index.json`)
			return { body: fixtureJson("sec-filing-index.synthetic.json") };
		if (url.pathname === `${NVDA_FOLDER}/nvda-ex99_1.htm`)
			return { body: fixture("sec-ex99.synthetic.htm") };
	}
	if (url.host === "api.gdeltproject.org")
		return { body: fixtureJson("gdelt-NVDA-2025-11.synthetic.json") };
	if (url.pathname === "/robots.txt")
		return url.host === "blocked.example.com"
			? { body: "User-agent: *\nDisallow: /news/\n" }
			: { status: 404, body: "" };
	if (url.host === "www.reuters.com")
		return { body: fixture("publisher-article.synthetic.html") };
	if (url.host === "paywalled.example.com")
		return { body: fixture("publisher-paywall.synthetic.html") };
	return undefined;
};

const setup = async (over: Partial<CollectDeps> = {}) => {
	const cacheDir = await tempDir();
	const clock = fakeClock("2026-01-10T12:00:00Z");
	const net = fakeFetch(route);
	const fmp = createFmpClient({
		apiKey: "test-key",
		cacheDir,
		fetch: net.fetch,
		offline: over.offline,
		...clock,
	});
	const deps: CollectDeps = {
		fmp,
		cacheDir,
		articleBody: "auto",
		minFmpWords: 150,
		secUserAgent: SEC_UA,
		fetch: net.fetch,
		...clock,
		...over,
	};
	return { deps, calls: net.calls };
};

describe("collect", () => {
	it("pass 1 without windows: prices, filings and FMP data, no bodies, no GDELT", async () => {
		const { deps, calls } = await setup();
		const b = await collect(NVDA, RANGE, deps);
		expect(b.needsWindows).toBe(true);
		expect(b.prices[0]?.date).toBe("2024-11-01");
		expect(b.market.length).toBe(b.prices.length);
		expect(b.earnings).toHaveLength(3);
		expect(b.grades.length).toBeGreaterThan(0);
		expect(calls.some((c) => c.url.host === "api.gdeltproject.org")).toBe(
			false,
		);
		const filing = b.news.find((a) => a.kind === "sec_filing");
		expect(filing).toMatchObject({
			form: "8-K",
			items: ["2.02", "9.01"],
			bodyStatus: "skipped",
			bodySource: "snippet",
		});
		const fmpArticle = b.news.find((a) => a.kind === "fmp_article");
		expect(fmpArticle).toMatchObject({
			bodySource: "fmp",
			bodyStatus: "ok",
			publishedAt: "2025-11-13T17:47:13-05:00",
		});
		expect(
			b.warnings.some((w) =>
				w.startsWith("fmp_news: not included in the FMP plan"),
			),
		).toBe(true);
		expect(
			b.warnings.some((w) => w.startsWith("fmp_press: not included")),
		).toBe(true);
		expect(b.warnings.some((w) => w.startsWith("economic-calendar:"))).toBe(
			true,
		);
		expect(b.warnings.some((w) => w.startsWith("price-target-news:"))).toBe(
			true,
		);
		expect(b.quality.errors).toEqual([]);
	});

	it("pass 2 with windows: filing text, GDELT deduped, publisher bodies, robots respected", async () => {
		const { deps, calls } = await setup({ windows: WINDOWS });
		const b = await collect(NVDA, RANGE, deps);
		expect(b.needsWindows).toBe(false);
		const filing = b.news.find((a) => a.kind === "sec_filing");
		expect(filing).toMatchObject({
			bodySource: "filing",
			bodyStatus: "ok",
			categoryHint: "earnings",
		});
		expect(filing?.body).toContain("Third Quarter Fiscal 2026");

		const gdelt = b.news.filter((a) => a.kind === "gdelt");
		expect(gdelt).toHaveLength(3);
		const reuters = gdelt.find((a) => a.publisher === "reuters.com");
		expect(reuters?.duplicates).toHaveLength(4);
		expect(reuters).toMatchObject({
			bodySource: "publisher",
			bodyStatus: "ok",
		});
		expect(
			gdelt.find((a) => a.publisher === "blocked.example.com"),
		).toMatchObject({
			bodyStatus: "blocked",
			bodySource: "snippet",
		});
		expect(
			gdelt.find((a) => a.publisher === "paywalled.example.com"),
		).toMatchObject({
			bodyStatus: "paywall",
			bodySource: "snippet",
		});
		expect(
			calls.some((c) =>
				c.url.href.startsWith("https://blocked.example.com/news/"),
			),
		).toBe(false);
		expect(calls.some((c) => c.url.host === "finance.yahoo.com")).toBe(false);
		expect(b.quality.stats.withBody).toBeGreaterThanOrEqual(3);
	});

	it("a second collect with the same inputs makes zero network calls", async () => {
		const { deps, calls } = await setup({ windows: WINDOWS });
		const first = await collect(NVDA, RANGE, deps);
		const n = calls.length;
		expect(n).toBeGreaterThan(0);
		const second = await collect(NVDA, RANGE, deps);
		expect(calls.length).toBe(n);
		expect(second.news).toEqual(first.news);
	});

	it("fmp-only never touches publisher sites", async () => {
		const { deps, calls } = await setup({
			windows: WINDOWS,
			articleBody: "fmp-only",
		});
		const b = await collect(NVDA, RANGE, deps);
		const hosts = new Set(calls.map((c) => c.url.host));
		expect(hosts.has("www.reuters.com")).toBe(false);
		expect(
			b.news
				.filter((a) => a.kind === "gdelt")
				.every((a) => a.bodySource === "snippet"),
		).toBe(true);
	});

	it("turns source failures into warnings and missing SEC_USER_AGENT into a warning", async () => {
		const { deps } = await setup({ windows: WINDOWS, secUserAgent: undefined });
		const failing = (async (input: string | URL | Request) => {
			const url = new URL(input instanceof Request ? input.url : input);
			if (url.host === "api.gdeltproject.org")
				throw new TypeError("fetch failed");
			return deps.fetch?.(input) as Promise<Response>;
		}) as typeof fetch;
		const b = await collect(NVDA, RANGE, { ...deps, fetch: failing });
		expect(b.warnings.some((w) => w.includes("SEC_USER_AGENT"))).toBe(true);
		expect(
			b.warnings.some((w) =>
				w.startsWith("gdelt: window 2025-11-12..2025-11-21 failed"),
			),
		).toBe(true);
		expect(b.news.some((a) => a.kind === "sec_filing")).toBe(false);
		expect(b.prices.length).toBeGreaterThan(0);
	});

	it("works offline from the cache, and reports misses as warnings", async () => {
		const { deps, calls } = await setup({ windows: WINDOWS });
		await collect(NVDA, RANGE, deps);
		const n = calls.length;
		const offlineFmp = createFmpClient({
			apiKey: "k",
			cacheDir: deps.cacheDir,
			offline: true,
			fetch: deps.fetch,
			now: deps.now,
		});
		const again = await collect(NVDA, RANGE, {
			...deps,
			fmp: offlineFmp,
			offline: true,
		});
		expect(calls.length).toBe(n);
		expect(again.news.length).toBeGreaterThan(0);
		const cold = await setup({ windows: WINDOWS, offline: true });
		const empty = await collect(NVDA, RANGE, cold.deps);
		expect(cold.calls).toHaveLength(0);
		expect(empty.quality.errors[0]).toContain("no price data");
	});
});
